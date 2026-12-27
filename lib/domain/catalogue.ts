import { z } from "zod";
import restaurants from "../../data/restaurants.json";
import dishes from "../../data/dishes.json";

const name = z.string().min(1).max(120);
const rating = z.number().min(0).max(5);
const restaurantId = z.string().regex(/^R\d{3}$/);
const restaurant = z.strictObject({
  id: restaurantId,
  name,
  city: name,
  cuisine: name,
  description: z.string().max(2048),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  rating,
  open_hours: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/),
  is_open: z.boolean(),
  price_band: z.int().positive(),
});
const dish = z.strictObject({
  id: z.string().regex(/^D\d{4}$/),
  restaurant_id: restaurantId,
  name,
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.int().min(0).max(5),
  allergens: z.array(name),
  price: z.int().positive(),
  prep_minutes: z.int().positive(),
  rating,
});

export function readCatalogue() {
  const kitchens = z.array(restaurant).length(120).parse(restaurants);
  const items = z.array(dish).length(3000).parse(dishes);
  const counts = new Map(kitchens.map((r) => [r.id, 0]));
  if (counts.size !== 120 || new Set(items.map((d) => d.id)).size !== 3000)
    throw Error("Duplicate dataset ID");
  for (const item of items) {
    const n = counts.get(item.restaurant_id);
    if (n === undefined) throw Error("Unknown restaurant for " + item.id);
    counts.set(item.restaurant_id, n + 1);
  }
  if ([...counts.values()].some((n) => n !== 25))
    throw Error("Expected 25 dishes per restaurant");
  return { kitchens, items };
}
