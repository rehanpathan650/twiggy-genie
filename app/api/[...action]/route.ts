import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  credentials,
  preferences,
  profileInput,
  tokenId,
  tokenName,
} from "../../../lib/domain/inputs";
import {
  AccountError,
  authenticate,
  evalToken,
  getProfile,
  issue,
  limit,
  logout,
  revoke,
  saveProfile,
  sessionAge,
  sessionUser,
  tokenUser,
} from "../../../lib/domain/accounts";

const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const ok = () =>
  reply(z.strictObject({ ok: z.literal(true) }).parse({ ok: true }));
const tokenResponse = (token: string) =>
  reply(z.strictObject({ token: z.string().length(43) }).parse({ token }));
const unauthorized = () => reply({ error: "Sign in required." }, 401);
function failure(error: unknown) {
  if (error instanceof AccountError)
    return reply({ error: error.message }, error.status);
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return reply({ error: "Check the submitted details." }, 400);
  return reply(
    { error: "Service temporarily unavailable. Please retry." },
    503,
  );
}
async function readBody(req: NextRequest) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    throw new AccountError(415, "JSON required.");
  const reader = req.body?.getReader();
  if (!reader) throw new AccountError(400, "Missing body.");
  const bytes = new Uint8Array(8192);
  let n = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (n + value.length > bytes.length) {
      await reader.cancel();
      throw new AccountError(413, "Request too large.");
    }
    bytes.set(value, n);
    n += value.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes.subarray(0, n))) as unknown;
}
export async function POST(req: NextRequest) {
  const action = req.nextUrl.pathname.slice(5);
  const secure = !!process.env.VERCEL || req.nextUrl.protocol === "https:";
  const cookie = {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
  };
  if (
    action !== "eval/token" &&
    req.headers.get("origin") !==
      (secure ? "https://" : "http://") + req.headers.get("host")
  )
    return reply({ error: "Origin rejected." }, 403);
  const ip = process.env.VERCEL
    ? (req.headers.get("x-vercel-forwarded-for")?.split(",")[0] ?? "unknown")
    : "local";
  try {
    const data = await readBody(req);
    if (action === "eval/token") {
      await limit(action, ip, 120);
      return tokenResponse(await evalToken(preferences.parse(data)));
    }
    if (action === "login" || action === "signup") {
      await limit(action, ip, action === "login" ? 20 : 12);
      const { email, password } = credentials.parse(data);
      if (action === "login") await limit("account", email, 8);
      const session = await authenticate(action, email, password);
      const response = ok();
      response.cookies.set("twiggy", session, {
        ...cookie,
        maxAge: sessionAge,
      });
      return response;
    }
    const session = req.cookies.get("twiggy")?.value;
    if (action === "logout") {
      z.strictObject({}).parse(data);
      if (session) await logout(session);
      const response = ok();
      response.cookies.set("twiggy", "", { ...cookie, maxAge: 0 });
      return response;
    }
    const uid = await sessionUser(session);
    if (!uid) return unauthorized();
    switch (action) {
      case "profile":
        await saveProfile(uid, profileInput.parse(data));
        return ok();
      case "tokens":
        await limit(action, uid, 10);
        if (!(await getProfile(uid)))
          throw new AccountError(409, "Complete your profile first.");
        return tokenResponse(await issue(uid, tokenName.parse(data).name));
      case "tokens/revoke":
        await revoke(uid, tokenId.parse(data).id);
        return ok();
      default:
        return reply({ error: "Unknown route." }, 404);
    }
  } catch (err) {
    return failure(err);
  }
}

export async function GET(req: NextRequest) {
  if (req.nextUrl.pathname !== "/api/profile")
    return reply({ error: "Unknown route." }, 404);
  try {
    const auth = req.headers.get("authorization");
    const uid =
      auth !== null
        ? await tokenUser(auth.match(/^Bearer (.+)$/i)?.[1] ?? "")
        : await sessionUser(req.cookies.get("twiggy")?.value);
    if (!uid) return unauthorized();
    const row = await getProfile(uid);
    if (!row) return reply({ error: "Finish onboarding first." }, 404);
    const { userId, ...profile } = row;
    // Assistant clients only need ordering preferences, not the user's street address.
    return reply(
      auth
        ? preferences.parse({
            city: row.city,
            diet: row.diet,
            allergens: row.allergens,
            budget: row.budget,
          })
        : profileInput.parse(profile),
    );
  } catch (err) {
    return failure(err);
  }
}
