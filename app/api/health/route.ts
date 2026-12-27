import { db } from "../../../lib/domain/accounts";
import { cacheStatus } from "../../../lib/domain/redis";
import { sql } from "drizzle-orm";
export async function GET() {
  const [postgres, redis] = await Promise.all([
    db()
      .execute(sql`select 1 from restaurants limit 1`)
      .then((x) => !!x.rowCount)
      .catch(() => false),
    cacheStatus(),
  ]);
  return Response.json(
    { postgres, redis },
    { status: postgres ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
