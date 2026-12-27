import { NextRequest } from "next/server";
import { z } from "zod";
import {
  edit,
  execute,
  share,
  join,
  history,
} from "../../../../lib/domain/commerce";
import { limit, sessionUser, tokenUser } from "../../../../lib/domain/accounts";
import { problem } from "../../../../lib/mcp";
import { tools, type Tool } from "../../../../lib/domain/rules";
import { readBody } from "../../../body";
export const maxDuration = 60;
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ operation: string }> },
) {
  const { operation } = await params;
  const rid = crypto.randomUUID();
  const json = (body: unknown, status = 200) =>
    Response.json(body, {
      status,
      headers: { "cache-control": "no-store", "X-Request-ID": rid },
    });
  const auth = req.headers.get("authorization");
  if (
    !auth &&
    req.headers.get("origin") !==
      (process.env.VERCEL ? "https:" : req.nextUrl.protocol) +
        "//" +
        req.headers.get("host")
  )
    return json({ error: "Invalid origin" }, 403);
  try {
    const body = await readBody(req);
    if (operation === "join") {
      const b = z
        .strictObject({
          key: z.string().length(32),
          person: z.unknown(),
          dish_id: z.string().optional(),
        })
        .parse(body);
      await limit("join", b.key, 60);
      return json(await join(b.key, { person: b.person, dish_id: b.dish_id }));
    }
    const uid = auth
      ? await tokenUser(auth.match(/^Bearer (.+)$/i)?.[1] ?? "")
      : await sessionUser(req.cookies.get("twiggy")?.value);
    if (!uid) return json({ error: "Please log in." }, 401);
    await limit("commerce", uid, 240);
    if (Object.hasOwn(tools, operation))
      return json(await execute(uid, operation as Tool, body));
    if (operation === "history") return json(await history(uid));
    if (operation === "clear" || operation === "reorder")
      return json(await edit(uid, operation, body));
    if (!auth && (operation === "share" || operation === "unshare"))
      return json(await share(uid, operation === "unshare"));
    if (operation === "events") {
      const { order_id } = tools.track_order.parse(body);
      return new Response(
        new ReadableStream({
          async start(controller) {
            let last = "";
            try {
              for (let i = 0; i < 10 && !req.signal.aborted; i++) {
                const o = await execute(uid, "track_order", { order_id });
                if (last !== o.status)
                  controller.enqueue(
                    new TextEncoder().encode(
                      "data: " + JSON.stringify(o) + "\n\n",
                    ),
                  );
                last = o.status;
                if (["DELIVERED", "CANCELLED"].includes(last)) break;
                await new Promise((r) => setTimeout(r, 4000));
              }
            } catch {
            } finally {
              try {
                controller.close();
              } catch {}
            }
          },
        }),
        {
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache, no-transform",
          },
        },
      );
    }
    return json({ error: "Unknown operation" }, 404);
  } catch (e) {
    const p = problem(e);
    console.warn(JSON.stringify({ rid, operation, code: p.code }));
    return json(
      { ...p, error: p.message },
      p.code === "429" ? 429 : p.code === "UNAVAILABLE" ? 503 : 400,
    );
  }
}
