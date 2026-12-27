import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { limit, tokenUser } from "../../lib/domain/accounts";
import { problem, server } from "../../lib/mcp";
export const runtime = "nodejs";
async function handle(req: Request) {
  const origin = req.headers.get("origin");
  if (
    origin &&
    origin !== new URL(req.url).origin &&
    origin !== process.env.MCP_INSPECTOR_ORIGIN
  )
    return new Response(null, { status: 403 });
  try {
    const uid = await tokenUser(
      req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1] ?? "",
    );
    if (!uid)
      return Response.json(
        { error: "Invalid bearer token" },
        { status: 401, headers: { "WWW-Authenticate": "Bearer" } },
      );
    if (req.method !== "POST")
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    await limit("mcp", uid, 300);
    const reader = req.body?.getReader();
    if (!reader) return new Response(null, { status: 400 });
    let length = 0;
    const bytes = new Uint8Array(65536);
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > bytes.length) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      bytes.set(value, length);
      length += value.length;
    }
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    const mcp = server(uid);
    await mcp.connect(transport);
    try {
      return await transport.handleRequest(
        new Request(req.url, {
          method: "POST",
          headers: req.headers,
          body: bytes.slice(0, length),
        }),
      );
    } finally {
      await mcp.close();
    }
  } catch (e) {
    const p = problem(e);
    return Response.json(p, { status: p.code === "429" ? 429 : 503 });
  }
}
export { handle as POST, handle as GET, handle as DELETE };
