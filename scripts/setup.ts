import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { z } from "zod";
import { seed } from "../lib/domain/seed";

import { invalidate } from "../lib/domain/redis";
async function main() {
  loadEnvConfig(process.cwd());
  const url = z
    .url({ protocol: /^postgres(ql)?$/ })
    .parse(process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL)
    .replace(/sslmode=require(?=&|$)/, "sslmode=verify-full");
  const pool = new Pool({
    connectionString: url,
    max: 2,
    connectionTimeoutMillis: 10000,
    statement_timeout: 30000,
  });
  try {
    const db = drizzle(pool);
    await migrate(db, { migrationsFolder: "drizzle" });
    if (process.env.MIGRATE_ONLY === "1") {
      console.log("Migrations applied");
      return;
    }
    console.log(JSON.stringify(await seed(db)));
    await invalidate();
  } finally {
    await pool.end();
  }
}
main().catch((error) => {
  console.error("Database setup failed", error.code ?? error.name);
  process.exitCode = 1;
});
