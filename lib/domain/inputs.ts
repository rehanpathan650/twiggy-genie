import { z } from "zod";

export const cities = {
  Bengaluru: [12.9716, 77.5946],
  Mumbai: [19.076, 72.8777],
  Delhi: [28.6139, 77.209],
  Chennai: [13.0827, 80.2707],
  Hyderabad: [17.385, 78.4867],
  Pune: [18.5204, 73.8567],
} as const;
export const diets = ["veg", "jain", "eggetarian", "nonveg"] as const;
export const allergens = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
] as const;
const allergy = z
  .string()
  .trim()
  .toLowerCase()
  .transform((a) => a.replace(/[ -]/g, "_").replace(/s$/, ""))
  .pipe(z.enum(allergens));
export const preferences = z.strictObject({
  city: z.enum(Object.keys(cities) as (keyof typeof cities)[]),
  diet: z.enum(diets),
  allergens: z
    .array(allergy)
    .max(32)
    .transform((xs) => [...new Set(xs)]),
  budget: z.int().positive().max(1000000),
});
export const profileInput = preferences.extend({
  address: z.string().trim().min(3).max(250),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type Profile = z.output<typeof profileInput>;
export const credentials = z.strictObject({
  email: z.email().max(254).toLowerCase(),
  password: z
    .string()
    .min(8)
    .refine(
      (s) => new TextEncoder().encode(s).length <= 72,
      "Maximum 72 bytes",
    ),
});
export const tokenName = z.strictObject({
  name: z.string().trim().min(1).max(60),
});
export const tokenId = z.strictObject({ id: z.uuid() });
export function destination(value: unknown) {
  return typeof value === "string" &&
    ([
      "/home",
      "/admin",
      "/genie",
      "/checkout",
      "/orders",
      "/profile",
      "/connect",
      "/onboarding",
      "/restaurants",
      "/",
    ].includes(value) ||
      /^\/(orders\/[0-9a-f-]{36}|restaurants\/R\d{3})$/.test(value))
    ? value
    : value === undefined
      ? "/home"
      : "/profile";
}
