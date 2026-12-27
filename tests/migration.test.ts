import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";

test("migrations replay safely and enforce unique confirmation use", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    for (let run = 0; run < 2; run++) {
      await migrate(db, { migrationsFolder: "drizzle" });
    }
    const tables = await client.query<{ name: string }>(
      "SELECT tablename AS name FROM pg_tables WHERE schemaname='public'",
    );
    expect(tables.rows.map((row) => row.name)).toEqual(
      expect.arrayContaining([
        "users",
        "profiles",
        "api_tokens",
        "restaurants",
        "dishes",
        "carts",
        "cart_items",
        "confirmations",
        "orders",
        "order_items",
      ]),
    );
    const indexes = await client.query(
      "SELECT 1 FROM pg_indexes WHERE tablename='orders' AND indexdef LIKE 'CREATE UNIQUE INDEX% (confirmation_id)'",
    );
    expect(indexes.rows).toHaveLength(1);
  } finally {
    await client.close();
  }
}, 60000);
