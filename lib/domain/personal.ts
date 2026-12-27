import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, AccountError } from "./accounts";
import {
  customerData,
  profiles,
  orders,
  orderItems,
  restaurants,
  users,
  adminLog,
} from "./schema";
import { catalogue } from "./discovery";
import { blocked, isOpen, travel, type Person } from "./rules";
export const change = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("visit"), id: z.string().regex(/^R\d+$/) }),
  z.strictObject({ op: z.literal("clear") }),
  z.strictObject({
    op: z.literal("heart"),
    id: z.string().regex(/^[RD]\d+$/),
    saved: z.boolean(),
  }),
  z.strictObject({
    op: z.enum(["save", "use", "remove"]),
    label: z.string().trim().min(1).max(32),
  }),
]);
export async function settings(uid: string) {
  const [row] = await db()
    .select()
    .from(customerData)
    .where(eq(customerData.userId, uid));
  return (
    row ?? {
      userId: uid,
      favourites: [],
      recent: [],
      addresses: [],
      verifiedAt: null,
    }
  );
}
export async function update(uid: string, input: z.infer<typeof change>) {
  await db().transaction(async (tx) => {
    const [p] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, uid))
      .for("update");
    if (!p) throw new AccountError(409, "Complete your profile first.");
    const [s] = await tx
      .select()
      .from(customerData)
      .where(eq(customerData.userId, uid))
      .for("update");
    let { favourites = [], recent = [], addresses = [] } = s ?? {};
    if (input.op === "clear") recent = [];
    else if (input.op === "visit" || input.op === "heart") {
      const id = input.id;
      if (
        (input.op === "visit" || input.saved) &&
        !(await catalogue(p.city)).some(
          (m) => m.r.id === id || m.items.some((d) => d.id === id),
        )
      )
        throw new AccountError(404, "Unavailable in your city.");
      if (input.op === "visit")
        recent = [id, ...recent.filter((x) => x !== id)].slice(0, 12);
      else {
        favourites = favourites.filter((x) => x !== id);
        if (input.saved) favourites.unshift(id);
        if (favourites.length > 250)
          throw new AccountError(409, "Remove a favourite before adding more.");
      }
    } else {
      const { label } = input;
      const existing = addresses.find((a) => a.label === label);
      if (input.op === "use") {
        if (!existing) throw new AccountError(404, "Address no longer saved.");
        const { city, address, lat, lng } = existing;
        await tx
          .update(profiles)
          .set({ city, address, lat, lng })
          .where(eq(profiles.userId, uid));
        return;
      }
      addresses = addresses.filter((a) => a.label !== label);
      if (input.op === "save") {
        if (existing)
          throw new AccountError(
            409,
            "Choose a new label or remove the existing one first.",
          );
        if (addresses.length >= 10)
          throw new AccountError(409, "You can save up to ten addresses.");
        addresses.push({
          label,
          city: p.city,
          address: p.address,
          lat: p.lat,
          lng: p.lng,
        });
      }
    }
    const values = { favourites, recent, addresses };
    await tx
      .insert(customerData)
      .values({ userId: uid, ...values })
      .onConflictDoUpdate({ target: customerData.userId, set: values });
  });
}
export async function past(uid: string) {
  return db()
    .select({
      dish_id: orderItems.dishId,
      quantity: orderItems.quantity,
      cuisine: restaurants.cuisine,
      at: orders.createdAt,
      price: orderItems.unitPrice,
    })
    .from(orders)
    .innerJoin(orderItems, eq(orders.id, orderItems.orderId))
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
    .where(and(eq(orders.userId, uid), isNull(orders.cancelledAt)))
    .orderBy(desc(orders.createdAt))
    .limit(80);
}
export function rank(
  menus: Awaited<ReturnType<typeof catalogue>>,
  p: Person,
  prefs: Pick<Awaited<ReturnType<typeof settings>>, "recent" | "favourites">,
  history: Awaited<ReturnType<typeof past>>,
  now = Date.now(),
) {
  const hour = new Date(now + 19800000).getUTCHours();
  const dish = new Map<string, number>(),
    cuisine = new Map<string, number>();
  for (const row of history) {
    const weight = 1 / (1 + Math.max(0, now - row.at.getTime()) / 2592000000);
    dish.set(row.dish_id, (dish.get(row.dish_id) ?? 0) + weight);
    cuisine.set(row.cuisine, (cuisine.get(row.cuisine) ?? 0) + weight);
  }
  const typical = history.length
    ? history.reduce((s, x) => s + x.price, 0) / history.length
    : p.budget * 0.65;
  const liked = new Set(prefs.favourites);
  return menus
    .filter((m) => isOpen(m.r))
    .flatMap(({ r, items }) => {
      const trip = travel(r, p),
        view = prefs.recent.indexOf(r.id);
      return items
        .filter((d) => d.price <= p.budget && !blocked(d, p))
        .map((d) => {
          const eta = d.prep_minutes + trip;
          const repeats = dish.get(d.id) ?? 0,
            affinity = cuisine.get(r.cuisine) ?? 0;
          const timely = (
            hour < 11
              ? /dosa|idli|poha|paratha|upma/i
              : hour >= 16 && hour < 18
                ? /chaat|roll|samosa|sandwich/i
                : /biryani|thali|rice|roti|dal/i
          ).test(d.name);
          const reason = liked.has(d.id)
            ? "Saved dish"
            : repeats
              ? "Ordered before"
              : liked.has(r.id)
                ? "Favourite kitchen"
                : affinity
                  ? "A cuisine you order"
                  : view >= 0
                    ? "Recently viewed"
                    : timely
                      ? "Fits this time of day"
                      : "Within your budget";
          const score =
            2 * d.rating +
            r.rating -
            eta / 15 -
            Math.abs(typical - d.price) / Math.max(typical, 1) +
            Math.min(6, repeats * 2) +
            Math.min(3, affinity * 0.6) +
            (liked.has(d.id) ? 8 : 0) +
            (liked.has(r.id) ? 4 : 0) +
            (view >= 0 ? 1.5 / (1 + view) : 0) +
            (timely ? 1 : 0);
          return {
            id: d.id,
            name: d.name,
            price: d.price,
            veg: d.veg_type,
            restaurant: r.name,
            rid: r.id,
            cuisine: r.cuisine,
            eta,
            score,
            reason,
            repeats,
          };
        });
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}
export async function recommendations(uid: string, p: Person) {
  const [menus, prefs, history] = await Promise.all([
    catalogue(p.city),
    settings(uid),
    past(uid),
  ]);
  const picks = rank(menus, p, prefs, history);
  return { menus, prefs, history, picks };
}
export async function identity(uid: string) {
  const [u] = await db()
    .select({ email: users.email, verified: customerData.verifiedAt })
    .from(users)
    .leftJoin(customerData, eq(users.id, customerData.userId))
    .where(eq(users.id, uid));
  return {
    ...u,
    admin: Boolean(
      u?.verified && u.email && uid === process.env.SUPER_ADMIN_USER_ID,
    ),
  };
}
export async function dashboard(uid: string) {
  if (!(await identity(uid)).admin)
    throw new AccountError(403, "Access denied.");
  await db()
    .insert(adminLog)
    .values({ userId: uid, action: "Viewed platform overview" });
  const result = await db().execute(
    sql`select (select count(*) from users where email is not null)::int as customers,(select count(*) from restaurants)::int as restaurants,(select count(*) from orders)::int as orders,(select count(*) from orders where cancelled_at is not null)::int as cancelled,(select count(*) from api_tokens where revoked_at is null and expires_at>now())::int as tokens`,
  );
  const log = await db()
    .select()
    .from(adminLog)
    .orderBy(desc(adminLog.createdAt))
    .limit(10);
  return { counts: result.rows[0], log };
}
import { apiTokens, sessions } from "./schema";
export async function adminRevoke(uid: string, target: string) {
  if (!(await identity(uid)).admin)
    throw new AccountError(403, "Access denied.");
  if (uid === target)
    throw new AccountError(400, "Use your profile to manage your own access.");
  await db().transaction(async (tx) => {
    const [account] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, target))
      .for("update");
    if (!account) throw new AccountError(404, "Account not found.");
    await tx.delete(sessions).where(eq(sessions.userId, target));
    await tx.delete(challenges).where(eq(challenges.userId, target));
    await tx
      .update(apiTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(apiTokens.userId, target), isNull(apiTokens.revokedAt)));
    await tx
      .insert(adminLog)
      .values({ userId: uid, action: "Revoked access for " + target });
  });
}
import { challenges } from "./schema";
