import { test, expect } from "vitest";
import { readCatalogue } from "../lib/domain/catalogue";
import intents from "../data/intents.json";
const { kitchens, items } = readCatalogue();
test("preserves fixture IDs and relationships", () => {
  expect(kitchens[0].id).toBe("R001");
  expect(items[0]).toMatchObject({ id: "D0001", restaurant_id: "R001" });
  expect(new Set(kitchens.map((r) => r.city)).size).toBe(6);
  expect(new Set(intents.map((i) => i.id)).size).toBe(40);
});
test("retains disabled restaurants, overnight schedules and non-spicy dishes", () => {
  expect(kitchens.filter((r) => !r.is_open)).toHaveLength(9);
  expect(kitchens.filter((r) => r.open_hours === "18:00-02:00")).toHaveLength(
    12,
  );
  expect(items.filter((d) => d.spice_level === 0)).toHaveLength(430);
});
