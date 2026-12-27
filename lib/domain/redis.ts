import Redis from "ioredis";
import { Redis as Upstash } from "@upstash/redis";
let client: Redis | undefined;
const remote =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Upstash({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
        retry: false,
        signal: () => AbortSignal.timeout(1200),
      })
    : null;
function local() {
  if (!process.env.REDIS_URL) return;
  if (!client) {
    client = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 0,
      connectTimeout: 800,
      commandTimeout: 1000,
      retryStrategy: () => 5000,
    });
    client.on("error", () => {});
  }
  return client;
}
export async function cacheStatus() {
  try {
    return (await (remote ?? local())?.ping()) === "PONG"
      ? "ready"
      : "disabled";
  } catch {
    return "unavailable";
  }
}
export async function cached<T>(
  key: string,
  load: () => Promise<T>,
): Promise<T> {
  const store = remote ?? local();
  if (!store) return load();
  try {
    const version = await store.get("catalogue-version");
    const id = "twiggy:" + version + ":" + key;
    const data = await store.get(id);
    if (data) return (typeof data === "string" ? JSON.parse(data) : data) as T;
    const fresh = await load();
    try {
      if (remote) await remote.set(id, JSON.stringify(fresh), { ex: 45 });
      else await local()?.set(id, JSON.stringify(fresh), "EX", 45);
    } catch {}
    return fresh;
  } catch {
    return load();
  }
}
export async function invalidate() {
  try {
    await (remote ?? local())?.incr("catalogue-version");
  } catch {}
  client?.disconnect();
}
export async function countRequests(key: string) {
  try {
    const store = remote ?? local();
    if (!store) return null;
    // Start a fixed 60-second window on the first attempt, as in PostgreSQL.
    const id = "limit:" + key;
    const script = `
      local hits = redis.call('INCR', KEYS[1])
      if hits == 1 then redis.call('EXPIRE', KEYS[1], 60) end
      return hits
    `;
    const hits = remote
      ? await remote.eval(script, [id], [])
      : await local()!.eval(script, 1, id);
    return Number(hits);
  } catch {
    return null;
  }
}
