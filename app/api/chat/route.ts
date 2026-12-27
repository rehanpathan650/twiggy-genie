import { NextRequest } from "next/server";
import { chat, chatInput, threads, thread } from "../../../lib/domain/genie";
import { limit, sessionUser, tokenUser } from "../../../lib/domain/accounts";
import { readBody } from "../../body";
import { problem } from "../../../lib/mcp";
export const maxDuration = 60;
async function handler(req: NextRequest) {
  try {
    const auth = req.headers.get("authorization");
    if (
      !auth &&
      req.method === "POST" &&
      req.headers.get("origin") !==
        (process.env.VERCEL ? "https:" : req.nextUrl.protocol) +
          "//" +
          req.headers.get("host")
    )
      return Response.json({ error: "Invalid origin" }, { status: 403 });
    const uid = auth
      ? await tokenUser(auth.match(/^Bearer (.+)$/i)?.[1] ?? "")
      : await sessionUser(req.cookies.get("twiggy")?.value);
    if (!uid)
      return Response.json({ error: "Please log in." }, { status: 401 });
    if (req.method === "GET") {
      const id = req.nextUrl.searchParams.get("id");
      return Response.json(
        id ? (await thread(uid, id)).messages : await threads(uid),
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    await limit("chat", uid, 30);
    const input = chatInput.parse(await readBody(req));
    const { id, turn } = await chat(uid, input);
    const chunks = [
      { id },
      ...(turn.reply.match(/\S+\s*/g)?.map((word) => ({ word })) ?? []),
      { turn },
    ];
    return new Response(
      new ReadableStream({
        async pull(controller) {
          const chunk = chunks.shift();
          if (!chunk) {
            controller.close();
            return;
          }
          controller.enqueue(
            new TextEncoder().encode(JSON.stringify(chunk) + "\n"),
          );
          if (!auth) await new Promise((r) => setTimeout(r, 20));
        },
      }),
      {
        headers: {
          "Content-Type": "application/x-ndjson",
          "Cache-Control": "no-store, no-transform",
        },
      },
    );
  } catch (e) {
    const p = problem(e);
    return Response.json(
      { error: p.message },
      { status: p.code === "429" ? 429 : 400 },
    );
  }
}
export { handler as GET, handler as POST };
