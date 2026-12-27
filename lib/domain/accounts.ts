import { randomBytes, createHash } from "node:crypto";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, gt, isNull, sql, desc, lt } from "drizzle-orm";
import { compare, hash } from "bcryptjs";
import { z } from "zod";
import { apiTokens, users, profiles, sessions, rateLimits } from "./schema";
import { cities, type Profile } from "./inputs";

import {countRequests} from './redis'
let pool: Pool | undefined;
export function db() {
  pool ??= new Pool({
    connectionString: z
      .url({ protocol: /^postgres(ql)?$/ })
      .parse(process.env.DATABASE_URL).replace(/sslmode=require(?=&|$)/,'sslmode=verify-full'),
    max: 4,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 10000,
    statement_timeout: 10000,
  });
  return drizzle(pool);
}
export class AccountError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const sessionAge = 7 * 24 * 3600;
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
const expiry = (seconds: number) => new Date(Date.now() + seconds * 1000);

export async function limit(scope: string, source: string, max: number) {
  const key = digest(scope + ":" + source);
  const redisHits=await countRequests(key);if(redisHits!==null){if(redisHits>max)throw new AccountError(429,"Too many requests.");return}
  const expired = sql`${rateLimits.expiresAt} <= now()`;
  const [row] = await db()
    .insert(rateLimits)
    .values({ key, hits: 1, expiresAt: expiry(60) })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        hits: sql`CASE WHEN ${expired} THEN 1 ELSE ${rateLimits.hits}+1 END`,
        expiresAt: sql`CASE WHEN ${expired} THEN now()+interval '1 minute' ELSE ${rateLimits.expiresAt} END`,
      },
    })
    .returning();
  if (row.hits > max)
    throw new AccountError(429, "Too many requests. Try again in one minute.");
  if (Math.random() < 0.02) {
    await db().delete(rateLimits).where(lt(rateLimits.expiresAt, new Date()));
    await db().delete(sessions).where(lt(sessions.expiresAt, new Date()));
  }
}

export async function authenticate(
  mode: "login" | "signup",
  email: string,
  password: string,
) {
  const session = secret();
  let userId: string;
  if (mode === "login") {
    const [user] = await db()
      .select()
      .from(users)
      .where(eq(users.email, email));
    // Keep the password comparison cost for unregistered addresses.
    const valid = await compare(
      password,
      user?.passwordHash ??
        "$2b$12$C6UzMDM.H6dfI/f/IKcEe.Os9e1TsoUb3CdxlbN7GMlkH9uMslY0.",
    );
    if (!user || !valid)
      throw new AccountError(401, "Email or password is incorrect.");
    userId = user.id;
  } else {
    const passwordHash = await hash(password, 12);
    await db().transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email, passwordHash })
        .onConflictDoNothing()
        .returning();
      if (!user)
        throw new AccountError(
          409,
          "Could not create an account. Try logging in.",
        );
      await tx
        .insert(sessions)
        .values({
          hash: digest(session),
          userId: user.id,
          expiresAt: expiry(sessionAge),
        });
    });
    return session;
  }
  await db()
    .insert(sessions)
    .values({ hash: digest(session), userId, expiresAt: expiry(sessionAge) });
  return session;
}
export async function sessionUser(session?: string) {
  if (!session) return null;
  const [row] = await db()
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.hash, digest(session)),
        gt(sessions.expiresAt, new Date()),
      ),
    );
  return row?.userId ?? null;
}
export async function logout(session: string) {
  await db()
    .delete(sessions)
    .where(eq(sessions.hash, digest(session)));
}
export async function getProfile(userId: string) {
  const [row] = await db()
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId));
  return row ?? null;
}
export async function saveProfile(userId: string, profile: Profile) {
  await db()
    .insert(profiles)
    .values({ ...profile, userId })
    .onConflictDoUpdate({ target: profiles.userId, set: profile });
}
export async function evalToken(
  profile: Omit<Profile, "address" | "lat" | "lng">,
) {
  const [lat, lng] = cities[profile.city];
  const token = secret();
  await db().transaction(async (tx) => {
    const [user] = await tx.insert(users).values({}).returning();
    await tx
      .insert(profiles)
      .values({
        ...profile,
        userId: user.id,
        lat,
        lng,
        address: profile.city + " city centre",
      });
    await tx
      .insert(apiTokens)
      .values({
        userId: user.id,
        name: "Evaluation",
        tokenHash: digest(token),
        expiresAt: expiry(86400),
      });
  });
  return token;
}
export async function issue(userId: string, name: string) {
  const token = secret();
  await db()
    .insert(apiTokens)
    .values({
      name,
      userId,
      tokenHash: digest(token),
      expiresAt: expiry(30 * 86400),
    });
  return token;
}
export async function tokenUser(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [row] = await db()
    .select()
    .from(apiTokens)
    .where(
      and(
        eq(apiTokens.tokenHash, digest(token)),
        gt(apiTokens.expiresAt, new Date()),
        isNull(apiTokens.revokedAt),
      ),
    );
  return row?.userId ?? null;
}
export async function listTokens(userId: string) {
  return db()
    .select({
      id: apiTokens.id,
      name: apiTokens.name,
      expires: apiTokens.expiresAt,
    })
    .from(apiTokens)
    .where(
      and(
        eq(apiTokens.userId, userId),
        isNull(apiTokens.revokedAt),
        gt(apiTokens.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(apiTokens.createdAt));
}
export async function revoke(userId: string, id: string) {
  const changed = await db()
    .update(apiTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(apiTokens.id, id),
        eq(apiTokens.userId, userId),
        isNull(apiTokens.revokedAt),
      ),
    )
    .returning({ id: apiTokens.id });
  if (!changed.length) throw new AccountError(404, "Token not found.");
}


