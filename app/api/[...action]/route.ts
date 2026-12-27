import { change, update, adminRevoke } from "../../../lib/domain/personal";
import {
  startInput,
  finishInput,
  requestEmail,
  finishEmail,
  mailReady,
} from "../../../lib/domain/email";
import { NextRequest, NextResponse, after } from "next/server";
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

export const maxDuration = 60;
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
import { readBody } from "../../body";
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
    if (action === "email/request") {
      const input = startInput.parse(data);
      await limit("mail-ip", ip, 12);
      await limit("mail", input.email, 3);
      if (!mailReady())
        throw new AccountError(
          503,
          "Email delivery is not configured yet. Use your password to log in.",
        );
      const uid =
        input.purpose === "verify" ? await sessionUser(session) : undefined;
      if (input.purpose === "verify" && !uid) return unauthorized();
      after(async () => {
        try {
          await requestEmail(input, uid ?? undefined);
        } catch {
          console.error("Transactional email delivery failed");
        }
      });
      return ok();
    }
    if (action === "email/confirm") {
      await limit("email-confirm", ip, 25);
      const input = finishInput.parse(data);
      const token = await finishEmail(
        input,
        (await sessionUser(session)) ?? undefined,
      );
      const response = ok();
      if (token || input.purpose === "reset")
        response.cookies.set("twiggy", token ?? "", {
          ...cookie,
          maxAge: token ? sessionAge : 0,
        });
      return response;
    }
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
      case "personal":
        await limit("personal", uid, 90);
        await update(uid, change.parse(data));
        return ok();
      case "admin/revoke":
        await limit("admin", uid, 5);
        await adminRevoke(
          uid,
          z.strictObject({ target: z.uuid() }).parse(data).target,
        );
        return ok();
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
