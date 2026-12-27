import { z } from "zod";
import { allergens, diets, preferences } from "./inputs";
import type { restaurants, dishes, profiles } from "./schema";
export type Restaurant = typeof restaurants.$inferSelect;
export type Dish = typeof dishes.$inferSelect;
export type Person = Pick<
  typeof profiles.$inferSelect,
  "city" | "lat" | "lng" | "diet" | "allergens" | "budget"
>;
const name = z.string().trim().min(1).max(120);
const price = z.int().min(0).max(1000000);
export const member = preferences
  .pick({ diet: true, allergens: true })
  .extend({ name: name.max(40), shared: z.boolean().default(false) });
export const restrictions = z.strictObject({
  diet: z.enum(diets).optional(),
  exclude: preferences.shape.allergens.optional(),
  max_total: price.optional(),
  max_eta: z.int().min(0).max(1440).optional(),
});
export const filters = restrictions.extend({
  city: name.optional(),
  cuisine: name.optional(),
  query: name.optional(),
  veg: z.boolean().optional(),
  max_price: price.optional(),
  min_rating: z.number().min(0).max(5).optional(),
  min_spice: z.int().min(0).max(5).optional(),
  max_spice: z.int().min(0).max(5).optional(),
  quantity: z.int().min(1).max(100).optional(),
  sort: z.enum(["rating", "price", "eta"]).optional(),
  include_closed: z.boolean().optional(),
});
export type Filters = z.output<typeof filters>;
export const tools = {
  search_restaurants: filters,
  get_menu: filters.extend({ restaurant_id: name }),
  add_to_cart: restrictions.extend({
    dish_id: name,
    quantity: z.int().min(0).max(100).default(1),
    replace_cart: z.boolean().optional(),
  }),
  view_cart: z.strictObject({}),
  preview_order: z.strictObject({}),
  place_order: z.strictObject({
    confirmation_id: z.uuid(),
    confirm_high_value: z.boolean().optional(),
    approve_budget: z.boolean().optional(),
  }),
  track_order: z.strictObject({ order_id: z.uuid().optional() }),
  cancel_order: z.strictObject({ order_id: z.uuid() }),
};
export type Tool = keyof typeof tools;
export class RuleError extends Error {
  constructor(
    public code: string,
    message: string,
    public suggestion = "Review your preferences or choose another dish.",
  ) {
    super(message);
  }
}
export function check(
  ok: unknown,
  code: string,
  message: string,
  suggestion?: string,
): asserts ok {
  if (!ok) throw new RuleError(code, message, suggestion);
}
export function isOpen(
  r: Pick<Restaurant, "is_open" | "open_hours">,
  time = Date.now(),
) {
  const [start, end] = r.open_hours
    .split("-")
    .map((x) => Number(x.slice(0, 2)) * 60 + Number(x.slice(-2)));
  const now = (Math.floor(time / 60000) + 330) % 1440;
  return (
    r.is_open &&
    (start > end ? now >= start || now < end : now >= start && now < end)
  );
}
export function nextOpening(
  r: Pick<Restaurant, "is_open" | "open_hours">,
  now = Date.now(),
) {
  if (!r.is_open) return "Reopening time unavailable";
  if (isOpen(r, now)) return "";
  const start = r.open_hours.slice(0, 5);
  const minutes = Number(start.slice(0, 2)) * 60 + Number(start.slice(3));
  const today = (Math.floor(now / 60000) + 330) % 1440;
  return (
    "Opens " +
    (today < minutes ? "today" : "tomorrow") +
    " at " +
    start +
    " IST"
  );
}
export function travel(r: Pick<Restaurant, "lat" | "lng">, p: Person) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((r.lat - p.lat) * rad) / 2) ** 2 +
    Math.cos(r.lat * rad) *
      Math.cos(p.lat * rad) *
      Math.sin(((r.lng - p.lng) * rad) / 2) ** 2;
  return Math.ceil(3 * 12742 * Math.asin(Math.sqrt(Math.min(1, a))));
}
export function stage(created: Date, cancelled: Date | null, now = Date.now()) {
  return cancelled
    ? "CANCELLED"
    : ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"][
        Math.max(0, Math.min(4, Math.floor((now - created.getTime()) / 30000)))
      ];
}
export function allows(d: Dish, diet: string) {
  if (!["veg", "egg", "nonveg"].includes(d.veg_type)) return false;
  switch (diet) {
    case "veg":
      return d.veg_type === "veg";
    case "jain":
      return d.veg_type === "veg" && d.jain_friendly === true;
    case "eggetarian":
      return d.veg_type !== "nonveg";
    case "nonveg":
      return true;
    default:
      return false;
  }
}
export function tags(d: Dish) {
  const list = new Set(d.allergens ?? []);
  if (/\bpeanut/i.test(d.name)) list.add("peanut");
  if (/\begg\b/i.test(d.name) || d.veg_type === "egg") list.add("egg");
  if (/prawn|crab/i.test(d.name)) list.add("shellfish");
  if (/paneer|butter|rasmalai|makhani|custard|jamun/i.test(d.name))
    list.add("dairy");
  return [...list];
}
export function blocked(
  d: Dish,
  p: Pick<Person, "diet" | "allergens">,
  f: Filters = {},
) {
  if (
    !allows(d, p.diet) ||
    (f.diet && !allows(d, f.diet)) ||
    (f.veg && !allows(d, "veg"))
  )
    return "Diet restriction";
  const avoid = [...p.allergens, ...(f.exclude ?? [])];
  if (
    avoid.length &&
    (!Array.isArray(d.allergens) ||
      d.allergens.some((a) => !allergens.some((x) => x === a)))
  )
    return "Unknown allergen data";
  const conflict = tags(d).filter((a) => avoid.includes(a));
  return conflict.length ? "Contains " + conflict.join(", ") : "";
}
export const receiptSchema = z.object({
  warnings: z.array(z.string()),
  checks: z.array(
    z.object({
      rule: z.string(),
      item: z.string(),
      outcome: z.enum(["pass", "warning"]),
      fields: z.string(),
    }),
  ),
});
export const lineSchema = z.object({
  dish_id: name,
  name,
  quantity: z.int(),
  price: z.int(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  members: z.array(name),
});
export const cartSchema = z.object({
  items: z.array(lineSchema),
  total: z.int(),
  eta_minutes: z.int(),
  restaurant_id: z.string(),
  restaurant: z.string(),
  budget: z.int(),
  request_budget: z.number().nullable(),
  warnings: z.array(z.string()),
});
export const previewSchema = cartSchema.extend({
  address: z.string(),
  confirmation_id: z.uuid(),
  expires_at: z.string(),
  extra_confirmation: z.boolean(),
  over_budget: z.boolean(),
  safety_receipt: receiptSchema,
});
export const orderSchema = z.object({
  order_id: z.uuid(),
  status: name,
  total: z.int(),
  created_at: z.string(),
  address: z.string(),
  restaurant: name,
  restaurant_id: name,
  eta_minutes: z.int(),
  items: z.array(
    lineSchema.pick({
      dish_id: true,
      name: true,
      price: true,
      quantity: true,
      members: true,
    }),
  ),
  safety_receipt: receiptSchema,
});
export const kitchenSchema = z.object({
  id: name,
  name,
  city: name,
  cuisine: name,
  is_open: z.boolean(),
  open_hours: name,
  next_open: z.string(),
  rating: z.number(),
  min_price: z.number(),
  eta_minutes: z.number(),
  best_dish: name,
});
export const menuItem = z.object({
  id: name,
  name,
  restaurant_id: name,
  veg_type: name,
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  price: z.number(),
  prep_minutes: z.number(),
  rating: z.number(),
  allergens: z.array(z.string()),
  eta_minutes: z.number(),
  blocked_reason: z.string(),
});
export const results = {
  search_restaurants: z.object({
    restaurants: z.array(kitchenSchema),
    relaxations: z.array(
      z.object({
        field: name,
        value: z.union([z.number(), z.string()]),
        count: z.int(),
        label: name,
      }),
    ),
  }),
  get_menu: z.object({
    restaurant_id: name,
    name,
    is_open: z.boolean(),
    cuisine: name,
    rating: z.number(),
    open_hours: name,
    dishes: z.array(menuItem),
  }),
  add_to_cart: cartSchema,
  view_cart: cartSchema,
  preview_order: previewSchema,
  place_order: orderSchema,
  track_order: orderSchema,
  cancel_order: orderSchema,
};
export type Result<K extends Tool> = z.output<(typeof results)[K]>;
