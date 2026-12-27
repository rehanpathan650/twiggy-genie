import express from "express";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, scryptSync, createHash } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { tools, execute, profile } from "./commerce.mjs";
import { reply } from "./agent.mjs";
const db = new DatabaseSync(process.env.DB || "genie.db");
db.exec(
  "CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,password TEXT,state TEXT); CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,uid TEXT,expires INTEGER)",
);
const hash = (s) => createHash("sha256").update(s).digest("hex");
const app = express();
app.use(express.json({ limit: "16kb" }), express.static("public"));
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && new URL(origin).host !== req.get("host"))
    return res.sendStatus(403);
  res.set("Cache-Control", "no-store");
  next();
});
app.post(["/api/eval/token", "/api/signup", "/api/login"], (req, res) => {
  const guest = req.path.endsWith("token"),
    b = req.body;
  let id = randomUUID(),
    email = null,
    password = null;
  if (!guest) {
    email = String(b.email).trim().toLowerCase();
    if (
      !email.includes("@") ||
      typeof b.password !== "string" ||
      b.password.length < 8
    )
      throw Error("Enter an email and at least eight password characters.");
    const row = db
      .prepare("SELECT id,password FROM users WHERE email=?")
      .get(email);
    if (row) id = row.id;
    password = scryptSync(b.password, id, 64).toString("hex");
    if (req.path.endsWith("login") && password !== row?.password)
      throw Error("Invalid login.");
    if (req.path.endsWith("signup") && row)
      throw Error("Email already registered.");
  }
  if (!req.path.endsWith("login"))
    db.prepare("INSERT INTO users VALUES(?,?,?,?)").run(
      id,
      email,
      password,
      JSON.stringify({ profile: profile.parse(b), lines: {}, orders: [] }),
    );
  const token = randomUUID() + randomUUID();
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
    hash(token),
    id,
    Date.now() + 86400000,
  );
  res.json({ token });
});
app.use((req, res, next) => {
  const session = db
    .prepare("SELECT uid FROM sessions WHERE hash=? AND expires>?")
    .get(
      hash(req.get("authorization")?.match(/^Bearer (.+)$/i)?.[1] || ""),
      Date.now(),
    );
  if (!session) return res.sendStatus(401);
  req.act = (fn) => {
    const u = JSON.parse(
      db.prepare("SELECT state FROM users WHERE id=?").get(session.uid).state,
    );
    const result = fn(u);
    db.prepare("UPDATE users SET state=? WHERE id=?").run(
      JSON.stringify(u),
      session.uid,
    );
    return result;
  };
  next();
});
app.get("/api/me", (req, res) =>
  res.json(
    req.act((u) => ({
      profile: u.profile,
      cart: execute(u, "view_cart", {}),
      order: u.orders.length ? execute(u, "track_order", {}) : null,
    })),
  ),
);
app.post("/api/profile", (req, res) =>
  res.json(
    req.act((u) => {
      u.profile = profile.parse(req.body);
      u.lines = {};
      u.filters = {};
      u.pending = null;
      return u.profile;
    }),
  ),
);
app.post("/api/tools/:name", (req, res) => {
  if (!Object.hasOwn(tools, req.params.name)) return res.sendStatus(404);
  res.json(req.act((u) => execute(u, req.params.name, req.body)));
});
app.post("/api/chat", async (req, res) => {
  const trace = [];
  const answer = req.act((u) => reply(u, req.body.text, trace));
  res.type("application/x-ndjson");
  res.write(JSON.stringify({ trace }) + "\n");
  for (const word of answer.split(" ")) {
    res.write(JSON.stringify({ word: word + " " }) + "\n");
    if (!process.env.TEST)
      await new Promise((resolve) => setTimeout(resolve, 28));
  }
  res.end();
});
app.post("/api/events", (req, res) => {
  res.type("text/event-stream");
  res.flushHeaders();
  let previous = "";
  const timer = setInterval(() => {
    const o = req.act((u) =>
      u.orders.length ? execute(u, "track_order", {}) : null,
    );
    if (o && previous !== o.order_id + o.status) {
      previous = o.order_id + o.status;
      res.write("data: " + JSON.stringify(o) + "\n\n");
    }
  }, 2000);
  res.on("close", () => clearInterval(timer));
});
app.post("/mcp", async (req, res) => {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });
  for (const [name, [inputSchema, outputSchema, description]] of Object.entries(
    tools,
  )) {
    server.registerTool(
      name,
      { description, inputSchema, outputSchema },
      (args) => {
        const result = req.act((u) => execute(u, name, args));
        return {
          content: [{ type: "text", text: JSON.stringify(result) }],
          structuredContent: result,
        };
      },
    );
  }
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => server.close());
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
app.all("/mcp", (req, res) => res.sendStatus(405));
app.use((error, req, res, next) =>
  res.status(400).json({ error: error.issues?.[0]?.message || error.message }),
);
export const listener = app.listen(Number(process.env.PORT ?? 3000), () =>
  console.log("Twiggy listening", listener.address().port),
);
