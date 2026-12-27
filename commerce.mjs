import { z } from "zod";
import { randomUUID } from "node:crypto";
import restaurants from "./twiggy_genie_v1/restaurants.json" with { type: "json" };
import dishes from "./twiggy_genie_v1/dishes.json" with { type: "json" };

const cities = [...new Set(restaurants.map((r) => r.city))];
const kitchens = restaurants.map(({ description, ...r }) => {
  const local = restaurants.filter((x) => x.city === r.city);
  const mean = (k) => local.reduce((s, x) => s + x[k], 0) / local.length;
  return {
    ...r,
    travel: Math.ceil(
      3 * Math.hypot(111 * (r.lat - mean("lat")), 106 * (r.lng - mean("lng"))),
    ),
  };
});
function ingredients(d) {
  const tags = new Set(d.allergens);
  for (const [tag, re] of Object.entries({
    egg: /egg\b/i,
    peanut: /peanut/i,
    dairy: /paneer|butter|rasmalai|custard|makhani|jamun/i,
    shellfish: /crab|prawn/i,
  }))
    if (re.test(d.name)) tags.add(tag);
  return [...tags];
}
const catalogue = dishes.map((d) => ({
  ...d,
  allergens: ingredients(d),
  eta_minutes:
    d.prep_minutes + kitchens.find((r) => r.id === d.restaurant_id).travel,
}));
const str = z.string().trim().min(1),
  num = z.number(),
  int = num.int().positive(),
  tags = z.array(str);
const allergy = tags
  .transform((xs) =>
    xs.flatMap((x) => {
      let a = x.toLowerCase().replace(/[ -]/g, "_").replace(/s$/, "");
      if (a === "nut") return ["peanut", "tree_nut"];
      return [{ milk: "dairy", soya: "soy", prawn: "shellfish" }[a] || a];
    }),
  )
  .pipe(
    z.array(
      z.enum([
        "egg",
        "peanut",
        "tree_nut",
        "dairy",
        "gluten",
        "shellfish",
        "soy",
        "fish",
      ]),
    ),
  );
export const profile = z.object({
  city: z.enum(cities),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: allergy.default([]),
  budget: int.default(1000),
  address: str.default("City centre"),
});
const dish = z.object({
  id: str,
  name: str,
  restaurant_id: str,
  price: int,
  veg_type: str,
  jain_friendly: z.boolean(),
  spice_level: num,
  allergens: tags,
  rating: num,
  prep_minutes: int,
  eta_minutes: int,
});
const kitchen = z.object({
  id: str,
  name: str,
  cuisine: str,
  city: str,
  rating: num,
  is_open: z.boolean(),
  eta_minutes: num,
  min_price: num,
});
const cart = {
  items: z.array(dish.extend({ quantity: int })),
  total: num,
  eta_minutes: num,
};
const order = {
  ...cart,
  order_id: str,
  status: str,
  address: str,
  created: num,
};
const filters = z
  .object({
    cuisine: str,
    veg: z.boolean(),
    max_price: num,
    min_rating: num,
    max_eta: num,
    query: str,
    min_spice: num,
    max_spice: num,
    exclude: allergy,
    jain: z.boolean(),
  })
  .partial();
const id = { restaurant_id: str },
  oid = { order_id: str.optional() };
export const tools = {
  search_restaurants: [
    filters,
    z.object({ restaurants: z.array(kitchen) }),
    "Open kitchens in your city. query matches kitchen or dish. ETA in minutes, prices INR.",
  ],
  get_menu: [
    filters.extend(id),
    z.object({ dishes: z.array(dish) }),
    "Available dishes respecting profile and filters",
  ],
  add_to_cart: [
    z.object({
      dish_id: str,
      quantity: int.max(100).default(1),
      replace_cart: z.boolean().default(false),
    }),
    z.object(cart),
    "Add servings. replace_cart replaces all lines atomically.",
  ],
  view_cart: [z.object({}), z.object(cart), "Show current cart"],
  clear_cart: [z.object({}), z.object(cart), "Remove all items"],
  preview_order: [
    z.object({}),
    z.object({
      ...cart,
      confirmation_id: str,
      expires: num,
      address: str,
      extra_confirmation: z.boolean(),
    }),
    "Show summary and ask for explicit approval. Above INR 2000 ask again before using confirm_high_value.",
  ],
  place_order: [
    z.object({
      confirmation_id: str,
      confirm_high_value: z.boolean().default(false),
    }),
    z.object(order),
    "Only after explicit user approval",
  ],
  track_order: [
    z.object(oid),
    z.object(order),
    "Track specified or latest order",
  ],
  cancel_order: [z.object(oid), z.object(order), "Cancel before preparation"],
};
function requireThat(ok, msg) {
  if (!ok) throw Error(msg);
}
export function execute(u, name, args) {
  const [input, output] = tools[name];
  const f = input.strict().parse(args),
    p = u.profile;
  const open = kitchens.filter((r) => r.city === p.city && r.is_open);
  const pin = p.address.match(/^(-?\d+\.?\d*),\s*(-?\d+\.?\d*)$/);
  const menu = pin
    ? open.flatMap((r) =>
        catalogue
          .filter((d) => d.restaurant_id === r.id)
          .map((d) => ({
            ...d,
            eta_minutes:
              d.prep_minutes +
              Math.ceil(
                3 * Math.hypot(111 * (r.lat - pin[1]), 106 * (r.lng - pin[2])),
              ),
          })),
      )
    : catalogue;
  const lower = (x) => x.toLowerCase();
  function safe(d) {
    return (
      open.some((r) => r.id === d.restaurant_id) &&
      (p.diet === "nonveg" ||
        d.veg_type === "veg" ||
        (p.diet === "eggetarian" && d.veg_type === "egg")) &&
      (p.diet !== "jain" || d.jain_friendly) &&
      d.price <= p.budget &&
      !p.allergens.some(
        (a) =>
          d.allergens.includes(a) || (a === "fish" && /fish/i.test(d.name)),
      )
    );
  }
  function list(r) {
    return menu.filter(
      (d) =>
        d.restaurant_id === r.id &&
        safe(d) &&
        (!f.cuisine || lower(r.cuisine).includes(lower(f.cuisine))) &&
        (!f.query || lower(r.name + " " + d.name).includes(lower(f.query))) &&
        (!f.veg || d.veg_type === "veg") &&
        (!f.jain || (d.jain_friendly && d.veg_type === "veg")) &&
        !f.exclude?.some((a) => d.allergens.includes(a)) &&
        d.price <= (f.max_price ?? Infinity) &&
        r.rating >= (f.min_rating ?? 0) &&
        d.eta_minutes <= (f.max_eta ?? Infinity) &&
        d.spice_level >= (f.min_spice ?? 0) &&
        d.spice_level <= (f.max_spice ?? 5),
    );
  }
  function summary(lines = u.lines) {
    const items = Object.entries(lines).map(([id, quantity]) => {
      const d = menu.find((x) => x.id === id);
      requireThat(
        d && safe(d),
        "Unavailable or outside your diet, allergy or budget limits.",
      );
      return { ...d, quantity };
    });
    const total = items.reduce((s, d) => s + d.price * d.quantity, 0);
    requireThat(total <= p.budget, "Over your ₹" + p.budget + " budget.");
    return {
      items,
      total,
      eta_minutes: Math.max(0, ...items.map((d) => d.eta_minutes)),
    };
  }
  function run() {
    switch (name) {
      case "search_restaurants":
        return {
          restaurants: open
            .flatMap((r) => {
              const ds = list(r);
              return ds.length
                ? [
                    {
                      ...r,
                      eta_minutes: Math.min(...ds.map((d) => d.eta_minutes)),
                      min_price: Math.min(...ds.map((d) => d.price)),
                    },
                  ]
                : [];
            })
            .sort((a, b) => b.rating - a.rating),
        };
      case "get_menu":
        return {
          dishes: open.filter((r) => r.id === f.restaurant_id).flatMap(list),
        };
      case "add_to_cart": {
        const lines = f.replace_cart ? {} : { ...u.lines };
        requireThat(/^D\d+$/.test(f.dish_id), "Invalid dish");
        lines[f.dish_id] = (lines[f.dish_id] || 0) + f.quantity;
        const next = summary(lines);
        requireThat(
          new Set(next.items.map((d) => d.restaurant_id)).size === 1,
          "One restaurant per order. Clear your cart first.",
        );
        u.lines = lines;
        u.pending = null;
        return next;
      }
      case "clear_cart":
        u.lines = {};
        u.pending = null;
        return summary();
      case "view_cart":
        return summary();
      case "preview_order": {
        const c = summary();
        requireThat(c.total, "Your cart is empty.");
        return (u.pending = {
          ...c,
          address: p.address,
          confirmation_id: randomUUID(),
          expires: Date.now() + 300000,
          extra_confirmation: c.total > 2000,
        });
      }
      case "place_order": {
        const a = u.pending;
        requireThat(
          a &&
            a.confirmation_id === f.confirmation_id &&
            Date.now() < a.expires,
          "Preview again before confirming.",
        );
        requireThat(
          !a.extra_confirmation || f.confirm_high_value,
          "Please confirm again above ₹2,000.",
        );
        const o = {
          ...summary(),
          address: p.address,
          created: Date.now(),
          status: "PLACED",
          order_id: randomUUID(),
        };
        u.orders.unshift(o);
        u.lines = {};
        u.pending = null;
        return o;
      }
      default: {
        const o = f.order_id
          ? u.orders.find((x) => x.order_id === f.order_id)
          : u.orders[0];
        requireThat(o, "No such order.");
        if (o.status !== "CANCELLED")
          o.status = [
            "PLACED",
            "ACCEPTED",
            "PREPARING",
            "OUT_FOR_DELIVERY",
            "DELIVERED",
          ][Math.min(4, Math.floor((Date.now() - o.created) / 15000))];
        if (name === "cancel_order") {
          requireThat(
            ["PLACED", "ACCEPTED"].includes(o.status),
            "Cancellation window closed.",
          );
          o.status = "CANCELLED";
        }
        return o;
      }
    }
  }
  return output.parse(run());
}
