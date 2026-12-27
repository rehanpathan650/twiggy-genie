import { sql, getTableColumns } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { readCatalogue } from "./catalogue";
import { restaurants, dishes } from "./schema";

// Only schema-owned column names go into SQL identifiers.
function updates(table: typeof restaurants | typeof dishes) {
  return Object.fromEntries(
    Object.entries(getTableColumns(table))
      .filter(([key]) => key !== "id")
      .map(([key, column]) => [
        key,
        sql`excluded.${sql.identifier(column.name)}`,
      ]),
  );
}
export async function seed(db: NodePgDatabase) {
  const { kitchens, items } = readCatalogue();
  await db.transaction(async (tx) => {
    await tx
      .insert(restaurants)
      .values(kitchens)
      .onConflictDoUpdate({
        target: restaurants.id,
        set: updates(restaurants),
      });
    for (let i = 0; i < items.length; i += 500) {
      await tx
        .insert(dishes)
        .values(items.slice(i, i + 500))
        .onConflictDoUpdate({ target: dishes.id, set: updates(dishes) });
    }
  });
  return { restaurants: kitchens.length, dishes: items.length };
}
