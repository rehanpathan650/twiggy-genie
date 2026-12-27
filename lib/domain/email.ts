import { randomBytes, randomInt, createHash } from "node:crypto";
import { compare, hash } from "bcryptjs";
import { and, eq, gt, lt } from "drizzle-orm";
import { z } from "zod";
import { users, sessions, apiTokens, challenges, customerData } from "./schema";
import { AccountError, db, sessionAge, limit } from "./accounts";
import { credentials } from "./inputs";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
export const startInput = z.strictObject({
  email: credentials.shape.email,
  purpose: z.enum(["login", "reset", "verify"]),
});
export const finishInput = startInput.extend({
  proof: z.union([
    z.string().regex(/^\d{6}$/),
    z.string().regex(/^[\w-]{43}$/),
  ]),
  password: credentials.shape.password.optional(),
});
type Start = z.infer<typeof startInput>;
const invalid = () =>
  new AccountError(
    400,
    "This code or link is invalid or expired. Request a new one.",
  );
const unavailable = () =>
  new AccountError(
    503,
    "Email delivery is unavailable. Please try again later.",
  );
const local = () =>
  process.env.NODE_ENV === "development" &&
  !process.env.VERCEL &&
  process.env.LOCAL_MAILBOX === "1";
function gmail() {
  const user = process.env.GMAIL_USER?.trim(),
    pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  return user && pass ? { user, pass } : null;
}
export function mailReady() {
  return (
    local() ||
    !!(
      (gmail() || (process.env.RESEND_API_KEY && process.env.EMAIL_FROM)) &&
      (process.env.APP_ORIGIN || process.env.VERCEL_PROJECT_PRODUCTION_URL)
    )
  );
}
export function emailHtml(subject: string, text: string) {
  const escapeHtml = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const link = text.split("\n").find((line) => line.startsWith("https://"));
  const code = text.match(/code is (\d{6})/)?.[1];
  if (!link || !code) throw unavailable();
  return (
    '<div style="font-family:Arial,sans-serif;max-width:480px;margin:24px auto;padding:28px;border:1px solid #dce6df;border-radius:16px;color:#17201b"><b style="color:#146b45">Twiggy Genie</b><h1 style="font-size:24px">' +
    escapeHtml(subject) +
    '</h1><p>Enter this code in the app or use the button below.</p><p style="font-size:32px;letter-spacing:6px;padding:16px;background:#f6f7f5;text-align:center">' +
    code +
    '</p><a style="display:inline-block;color:white;background:#146b45;padding:14px 20px;border-radius:8px;text-decoration:none" href="' +
    escapeHtml(link) +
    '">' +
    escapeHtml(subject) +
    '</a><p style="color:#5f6b64">Use once within 10 minutes. Never share this code. If you did not request this email, ignore it.</p></div>'
  );
}
async function deliver(to: string, subject: string, text: string) {
  if (local()) {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    const dir = join(process.cwd(), ".next", "local-inbox");
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(join(dir, digest(to) + ".txt"), subject + "\n" + text, {
      mode: 0o600,
    });
    return;
  }
  const auth = gmail();
  if (auth) {
    const { createTransport } = await import("nodemailer");
    const transport = createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    try {
      const result = await transport.sendMail({
        from: { name: "Twiggy Genie", address: auth.user },
        to,
        subject,
        text,
        html: emailHtml(subject, text),
      });
      if (!result.accepted.length) throw unavailable();
    } finally {
      transport.close();
    }
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(9000),
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [to],
      subject,
      text,
    }),
  });
  if (!response.ok) throw unavailable();
}
export async function requestEmail(input: Start, uid?: string, send = deliver) {
  if (send === deliver && !mailReady()) throw unavailable();
  const { email, purpose } = input;
  const [user] = await db()
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));
  if (!user || (purpose === "verify" && user.id !== uid)) return;
  const link = secret(),
    code = randomInt(1000000).toString().padStart(6, "0");
  const data = {
    purpose,
    linkHash: digest(link),
    codeHash: await hash(code, 10),
    attempts: 0,
    expiresAt: new Date(Date.now() + 600000),
  };
  await db()
    .insert(challenges)
    .values({ ...data, userId: user.id })
    .onConflictDoUpdate({ target: challenges.userId, set: data });
  const base = local()
    ? process.env.APP_ORIGIN || "http://localhost:3102"
    : process.env.APP_ORIGIN ||
      "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = new URL("/access", base);
  if (send === deliver && !local() && url.protocol !== "https:")
    throw unavailable();
  url.hash = new URLSearchParams({ email, purpose, proof: link }).toString();
  const subject = {
    login: "Log in to Twiggy Genie",
    reset: "Reset your Twiggy password",
    verify: "Verify your Twiggy email",
  }[purpose];
  await send(
    email,
    subject,
    subject +
      "\n\nYour code is " +
      code +
      ". Or open this link and confirm your request.\n\n" +
      url +
      "\n\nUse once within 10 minutes. Never share this code. If you did not request this, ignore this message.",
  );
}
export async function finishEmail(
  { email, purpose, proof, password }: z.infer<typeof finishInput>,
  uid?: string,
) {
  await limit("proof", email, 10);
  const [user] = await db()
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));
  if (!user || (purpose === "verify" && uid !== user.id)) throw invalid();
  const session = secret();
  const success = await db().transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.userId, user.id),
          eq(challenges.purpose, purpose),
          gt(challenges.expiresAt, new Date()),
          lt(challenges.attempts, 5),
        ),
      )
      .for("update");
    if (!row) return false;
    const valid =
      proof.length === 6
        ? await compare(proof, row.codeHash)
        : digest(proof) === row.linkHash;
    if (!valid) {
      await tx
        .update(challenges)
        .set({ attempts: row.attempts + 1 })
        .where(eq(challenges.userId, user.id));
      return false;
    }
    await tx.delete(challenges).where(eq(challenges.userId, user.id));
    const verifiedAt = new Date();
    await tx
      .insert(customerData)
      .values({ userId: user.id, verifiedAt })
      .onConflictDoUpdate({ target: customerData.userId, set: { verifiedAt } });
    if (purpose === "reset") {
      if (!password) throw invalid();
      await tx
        .update(users)
        .set({ passwordHash: await hash(password, 12) })
        .where(eq(users.id, user.id));
      await tx.delete(sessions).where(eq(sessions.userId, user.id));
      await tx
        .update(apiTokens)
        .set({ revokedAt: verifiedAt })
        .where(eq(apiTokens.userId, user.id));
    }
    if (purpose === "login")
      await tx
        .insert(sessions)
        .values({
          hash: digest(session),
          userId: user.id,
          expiresAt: new Date(Date.now() + sessionAge * 1000),
        });
    return true;
  });
  if (!success) throw invalid();
  return purpose === "login" ? session : null;
}
