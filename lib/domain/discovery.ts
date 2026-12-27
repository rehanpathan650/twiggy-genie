import { eq } from "drizzle-orm";
import { db } from "./accounts";
import { restaurants, dishes } from "./schema";
import {
  blocked,
  travel,
  isOpen,
  nextOpening,
  tags,
  type Filters,
  type Person,
  type Dish,
  type Restaurant,
  check,
} from "./rules";
import { cached } from "./redis";

export async function catalogue(city: string) {
  return cached("menus:" + city, async () => {
    const rows = await db()
      .select({ r: restaurants, d: dishes })
      .from(restaurants)
      .innerJoin(dishes, eq(dishes.restaurant_id, restaurants.id))
      .where(eq(restaurants.city, city))
      .orderBy(dishes.id);
    const menus = new Map<
      string,
      { r: Omit<Restaurant, "description">; items: Dish[] }
    >();
    for (const { r, d } of rows) {
      if (!menus.has(r.id)) {
        const { description, ...info } = r;
        menus.set(r.id, { r: info, items: [] });
      }
      menus.get(r.id)!.items.push(d);
    }
    return [...menus.values()];
  });
}

export async function discover(p: Person, f: Filters, restaurantId?: string) {
  const menus = await catalogue(p.city);
  const q = (f.query ?? "").toLowerCase();
  const matches =
    f.city === undefined || f.city.toLowerCase() === p.city.toLowerCase();
  const list = menus.map(({ r, items }) => {
    const open = isOpen(r),
      trip = travel(r, p);
    return {
      ...r,
      next_open: nextOpening(r),
      is_open: open,
      dishes: items.map((d) => ({
        ...d,
        allergens: tags(d),
        eta_minutes: d.prep_minutes + trip,
        blocked_reason: blocked(d, p, f) || (!open ? "Restaurant closed" : ""),
      })),
    };
  });
  if (restaurantId) {
    const menu = list.find((r) => r.id === restaurantId);
    check(menu, "NOT_FOUND", "No such restaurant in your city.");
    return {
      ...menu,
      restaurant_id: menu.id,
      dishes: menu.dishes
        .filter((d) => !q || d.name.toLowerCase().includes(q))
        .map((d) => ({
          ...d,
          blocked_reason:
            d.blocked_reason ||
            (d.price > (f.max_price ?? Infinity) ||
            d.price * (f.quantity ?? 1) > (f.max_total ?? Infinity)
              ? "Above requested price"
              : d.eta_minutes > (f.max_eta ?? Infinity)
                ? "Outside requested ETA"
                : ""),
        })),
    };
  }
  const candidates = list.flatMap((r) =>
    r.dishes
      .filter(
        (d) =>
          matches &&
          (!d.blocked_reason ||
            (f.include_closed && d.blocked_reason === "Restaurant closed")) &&
          (r.name + " " + d.name + " " + r.cuisine).toLowerCase().includes(q),
      )
      .map((d) => ({ r, d })),
  );
  type Candidate = (typeof candidates)[number];
  function fits({ r, d }: Candidate, x: Filters) {
    return (
      (!x.cuisine ||
        r.cuisine.toLowerCase().includes(x.cuisine.toLowerCase())) &&
      r.rating >= (x.min_rating ?? 0) &&
      d.price <= (x.max_price ?? Infinity) &&
      d.price * (x.quantity ?? 1) <= (x.max_total ?? Infinity) &&
      d.eta_minutes <= (x.max_eta ?? Infinity) &&
      d.spice_level >= (x.min_spice ?? 0) &&
      d.spice_level <= (x.max_spice ?? 5)
    );
  }
  const selected = candidates.filter((c) => fits(c, f));
  const hits = list
    .flatMap((r) => {
      const ds = selected
        .filter((c) => c.r.id === r.id)
        .map((c) => c.d)
        .sort((a, b) => b.rating - a.rating || a.price - b.price);
      return ds.length
        ? [
            {
              id: r.id,
              name: r.name,
              city: r.city,
              cuisine: r.cuisine,
              rating: r.rating,
              is_open: r.is_open,
              open_hours: r.open_hours,
              next_open: r.next_open,
              min_price: Math.min(...ds.map((d) => d.price)),
              eta_minutes: Math.min(...ds.map((d) => d.eta_minutes)),
              best_dish: ds[0].id,
            },
          ]
        : [];
    })
    .sort(
      (a, b) =>
        Number(b.is_open) - Number(a.is_open) ||
        (f.sort === "eta"
          ? a.eta_minutes - b.eta_minutes
          : f.sort === "price"
            ? a.min_price - b.min_price
            : b.rating - a.rating),
    );
  const relaxations: {
    field: string;
    value: number | string;
    count: number;
    label: string;
  }[] = [];
  if (!hits.length) {
    const fields = [
      "max_total",
      "max_price",
      "max_eta",
      "min_rating",
      "min_spice",
      "max_spice",
      "cuisine",
    ] as const;
    for (const key of fields) {
      if (f[key] === undefined) continue;
      const options = candidates.filter(
        (c) => c.r.is_open && fits(c, { ...f, [key]: undefined }),
      );
      if (!options.length) continue;
      const value =
        key === "cuisine"
          ? ""
          : (key.startsWith("min") ? Math.max : Math.min)(
              ...options.map(
                ({ r, d }) =>
                  ({
                    max_price: d.price,
                    max_total: d.price * (f.quantity ?? 1),
                    min_rating: r.rating,
                    max_eta: d.eta_minutes,
                    min_spice: d.spice_level,
                    max_spice: d.spice_level,
                  })[key],
              ),
            );
      const count = options.filter((c) =>
        fits(c, { ...f, [key]: value }),
      ).length;
      const diff = Math.abs(Number(value) - Number(f[key]));
      const label =
        key === "cuisine"
          ? "Any cuisine"
          : key === "max_total" || key === "max_price"
            ? "₹" + value + " (+₹" + diff + ")"
            : key === "max_eta"
              ? value + " min (+" + diff + " min)"
              : key.replace("_", " ") + " " + value;
      if (count) relaxations.push({ field: key, value, count, label });
    }
  }
  return { restaurants: hits, relaxations: relaxations.slice(0, 3) };
}
