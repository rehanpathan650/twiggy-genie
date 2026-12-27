import { it, expect } from "vitest";
import { evalToken, tokenUser, db } from "../lib/domain/accounts";
import { execute, share, join } from "../lib/domain/commerce";
import { localClient, type Trace } from "../lib/mcp";
import { confirmations } from "../lib/domain/schema";
import { eq } from "drizzle-orm";
it.skipIf(process.env.TEST_DATABASE !== "local")(
  "Postgres and SDK • isolated carts, allergen blocks, expiry, concurrent checkout and receipts",
  async () => {
    const user = async () =>
      (await tokenUser(
        await evalToken({
          diet: "veg",
          allergens: ["peanut"],
          city: "Bengaluru",
          budget: 400,
        }),
      ))!;
    const uid = await user(),
      other = await user();
    const trace: Trace[] = [];
    const client = await localClient(uid, trace);
    const { restaurants } = await client.call("search_restaurants");
    expect(restaurants.length).toBeGreaterThan(0);
    expect(JSON.stringify(restaurants)).not.toMatch(/description|IMPORTANT/);
    const dish_id = restaurants[0].best_dish;
    const none = await execute(uid, "search_restaurants", { max_total: 1 });
    for (const opt of none.relaxations)
      expect(
        (await execute(uid, "search_restaurants", { [opt.field]: opt.value }))
          .restaurants.length,
      ).toBeGreaterThan(0);
    await expect(
      execute(uid, "add_to_cart", { dish_id: "D0002" }),
    ).rejects.toThrow();
    await client.call("add_to_cart", { dish_id, quantity: 1 });
    expect((await execute(other, "view_cart", {})).total).toBe(0);
    const { key } = (await share(uid)) as { key: string };
    await expect(
      join(key, {
        person: { name: "Guest", diet: "veg", allergens: [] },
        dish_id: "D0002",
      }),
    ).rejects.toThrow();
    const first = await client.call("preview_order");
    const place = (id: string, who = uid, high = true) =>
      execute(who, "place_order", {
        confirmation_id: id,
        approve_budget: true,
        confirm_high_value: high,
      });
    await expect(place(first.confirmation_id, other)).rejects.toThrow();
    await db()
      .update(confirmations)
      .set({ expiresAt: new Date(0) })
      .where(eq(confirmations.id, first.confirmation_id));
    await expect(place(first.confirmation_id)).rejects.toThrow();
    const changed = await client.call("preview_order");
    await client.call("add_to_cart", { dish_id, quantity: 60 });
    await expect(place(changed.confirmation_id)).rejects.toThrow();
    const a = await client.call("preview_order");
    expect(a.extra_confirmation).toBe(true);
    await expect(place(a.confirmation_id, uid, false)).rejects.toThrow();
    const both = await Promise.allSettled([
      place(a.confirmation_id),
      place(a.confirmation_id),
    ]);
    expect(both.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const o = await client.call("track_order");
    expect(o.safety_receipt).toEqual(a.safety_receipt);
    expect(
      o.safety_receipt.checks.every((c) =>
        o.items.some((i) => i.dish_id === c.item),
      ),
    ).toBe(true);
    await expect(place(a.confirmation_id)).rejects.toThrow();
    await expect(
      execute(other, "track_order", { order_id: o.order_id }),
    ).rejects.toThrow();
    expect(
      (await client.call("cancel_order", { order_id: o.order_id })).status,
    ).toBe("CANCELLED");
    await client.close();
  },
  40000,
);
