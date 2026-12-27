import { and, eq, desc, gt, inArray, isNull, sql } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { db, getProfile } from "./accounts";
import {
  carts,
  cartItems,
  orders,
  orderItems,
  confirmations,
  profiles,
  restaurants,
  dishes,
  groups,
} from "./schema";
import {
  tools,
  results,
  member,
  restrictions,
  check,
  blocked,
  isOpen,
  travel,
  tags,
  stage,
  receiptSchema,
  type Tool,
  type Result,
  type Filters,
} from "./rules";
import { discover } from "./discovery";

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
type Member = z.output<typeof member>;
const guests = z
  .array(member)
  .max(50)
  .nullable()
  .transform((xs) => xs ?? []);
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const notice =
  "Allergens are restaurant-reported. Cross-contact cannot be ruled out.";
async function snapshot(
  tx: Tx,
  p: typeof profiles.$inferSelect,
  strict: boolean,
) {
  const [cart] = await tx
    .select()
    .from(carts)
    .where(eq(carts.userId, p.userId));
  const rows = cart
    ? await tx
        .select({ line: cartItems, d: dishes, r: restaurants })
        .from(cartItems)
        .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
        .innerJoin(restaurants, eq(dishes.restaurant_id, restaurants.id))
        .where(eq(cartItems.cartId, cart.id))
        .orderBy(dishes.id)
        .for("share")
    : [];
  const f = restrictions.parse(cart?.restrictions ?? {});
  const checks: z.output<typeof receiptSchema>["checks"] = [];
  const warnings = new Set<string>();
  let total = 0,
    eta = 0;
  const everyone = rows.flatMap(({ line }) => guests.parse(line.members));
  const items = rows.map(({ line, d, r }) => {
    const members = guests.parse(line.members);
    const eaters = members.some((m) => m.shared) ? everyone : members;
    const reason =
      blocked(d, p, f) || eaters.map((m) => blocked(d, m)).find(Boolean);
    const time = travel(r, p) + d.prep_minutes;
    const issues = [
      reason,
      r.city !== p.city || r.id !== cart.restaurantId
        ? "Outside your delivery area"
        : "",
      !isOpen(r) ? "Restaurant closed" : "",
      time > (f.max_eta ?? Infinity) ? "Delivery deadline exceeded" : "",
    ].filter(Boolean);
    for (const issue of issues)
      if (issue) {
        warnings.add(issue);
        if (strict) check(false, "BLOCKED", issue);
      }
    total += line.quantity * d.price;
    eta = Math.max(eta, time);
    for (const [rule, fields] of Object.entries({
      Diet: [
        p.diet,
        f.diet,
        d.veg_type,
        d.jain_friendly ? "Jain friendly" : "",
        ...eaters.map((m) => m.diet),
      ]
        .filter(Boolean)
        .join(" · "),
      Allergens:
        "Excluded: " +
        [
          ...p.allergens,
          ...(f.exclude ?? []),
          ...eaters.flatMap((m) => m.allergens),
        ].join(", ") +
        " / Listed: " +
        (tags(d).join(", ") || "none"),
      Availability: r.name + " · " + r.open_hours + " IST",
      ETA:
        d.prep_minutes +
        " min prep + " +
        (time - d.prep_minutes) +
        " min travel",
    }))
      checks.push({ rule, item: d.id, outcome: "pass", fields });
    return {
      dish_id: d.id,
      name: d.name,
      price: d.price,
      quantity: line.quantity,
      spice_level: d.spice_level,
      allergens: tags(d),
      members: members.map((m) => m.name),
    };
  });
  if (total > (cart?.requestBudget ?? Infinity)) {
    if (strict)
      check(
        false,
        "BUDGET",
        "This exceeds your requested ₹" + cart.requestBudget + " limit.",
        "Reduce the quantity or choose a cheaper dish.",
      );
    warnings.add("Above requested budget");
  }
  if (total > p.budget)
    warnings.add(
      "Above your ₹" + p.budget + " default budget. Approval required.",
    );
  if (total > 2000) warnings.add("Above ₹2,000. Confirm twice.");
  for (const item of items)
    checks.push({
      rule: "Budget",
      item: item.dish_id,
      outcome: total > p.budget ? "warning" : "pass",
      fields:
        "₹" +
        total +
        " total · ₹" +
        p.budget +
        " default" +
        (cart?.requestBudget ? " · ₹" + cart.requestBudget + " limit" : ""),
    });
  const summary = {
    items,
    total,
    eta_minutes: eta,
    restaurant_id: cart?.restaurantId ?? "",
    restaurant: rows[0]?.r.name ?? "",
    budget: p.budget,
    request_budget: cart?.requestBudget ?? null,
    warnings: [...warnings],
  };
  const receipt = { checks, warnings: [...warnings, notice] };
  const hash = digest(
    JSON.stringify([
      cart?.id,
      p,
      f,
      summary,
      receipt,
      rows.map((x) => x.line.members),
    ]),
  );
  return { summary, receipt, hash };
}
async function details(tx: Tx, o: typeof orders.$inferSelect) {
  const lines = await tx
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, o.id));
  const [r] = await tx
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, o.restaurantId));
  return results.track_order.parse({
    order_id: o.id,
    status: stage(o.createdAt, o.cancelledAt),
    restaurant: r.name,
    restaurant_id: o.restaurantId,
    address: o.address,
    total: o.total,
    created_at: o.createdAt.toISOString(),
    eta_minutes: o.etaMinutes,
    safety_receipt: o.receipt,
    items: lines.map((l) => ({
      dish_id: l.dishId,
      name: l.name,
      quantity: l.quantity,
      price: l.unitPrice,
      members: guests.parse(l.members).map((m) => m.name),
    })),
  });
}
export async function history(uid: string) {
  return db().transaction(async (tx) => {
    const all = await tx
      .select()
      .from(orders)
      .where(eq(orders.userId, uid))
      .orderBy(desc(orders.createdAt))
      .limit(50);
    if (!all.length) return [];
    const lines = await tx
      .select()
      .from(orderItems)
      .where(
        inArray(
          orderItems.orderId,
          all.map((o) => o.id),
        ),
      );
    return all.map((o) => ({
      order_id: o.id,
      status: stage(o.createdAt, o.cancelledAt),
      total: o.total,
      created_at: o.createdAt.toISOString(),
      items: lines
        .filter((l) => l.orderId === o.id)
        .map((l) => l.quantity + " × " + l.name),
    }));
  });
}
async function invalidate(tx: Tx, uid: string) {
  await tx
    .update(confirmations)
    .set({ usedAt: new Date() })
    .where(and(eq(confirmations.userId, uid), isNull(confirmations.usedAt)));
}
async function run(
  uid: string,
  name: Tool | "clear" | "reorder",
  raw: unknown,
  guest?: { hash: string; person: Member },
) {
  if (name === "search_restaurants" || name === "get_menu") {
    const p = await getProfile(uid);
    check(p, "PROFILE", "Complete your profile first.");
    const f = tools[name].parse(raw);
    return discover(
      p,
      f,
      name === "get_menu" ? tools.get_menu.parse(raw).restaurant_id : undefined,
    );
  }
  return db().transaction(async (tx) => {
    const [p] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, uid))
      .for("update");
    check(p, "PROFILE", "Complete your profile first.");
    if (guest) {
      const [link] = await tx
        .select()
        .from(groups)
        .where(
          and(
            eq(groups.hash, guest.hash),
            eq(groups.userId, uid),
            gt(groups.expiresAt, new Date()),
          ),
        )
        .for("share");
      check(link, "EXPIRED", "Group link expired.");
    }
    if (
      name === "track_order" ||
      name === "cancel_order" ||
      name === "reorder"
    ) {
      const { order_id } =
        name === "track_order"
          ? tools.track_order.parse(raw)
          : tools.cancel_order.parse(raw);
      const [o] = await tx
        .select()
        .from(orders)
        .where(
          and(
            eq(orders.userId, uid),
            order_id ? eq(orders.id, order_id) : undefined,
          ),
        )
        .orderBy(desc(orders.createdAt))
        .limit(1)
        .for("update");
      check(o, "NOT_FOUND", "No order found.");
      if (name === "reorder") {
        const lines = await tx
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, o.id));
        await tx.delete(groups).where(eq(groups.userId, uid));
        await tx.delete(carts).where(eq(carts.userId, uid));
        const [cart] = await tx
          .insert(carts)
          .values({ userId: uid, restaurantId: o.restaurantId })
          .returning();
        await tx
          .insert(cartItems)
          .values(
            lines.map((l) => ({
              cartId: cart.id,
              dishId: l.dishId,
              quantity: l.quantity,
              members: l.members,
            })),
          );
        await invalidate(tx, uid);
        return (await snapshot(tx, p, true)).summary;
      }
      if (name === "cancel_order") {
        check(
          ["PLACED", "ACCEPTED"].includes(stage(o.createdAt, o.cancelledAt)),
          "TOO_LATE",
          "This order can no longer be cancelled.",
        );
        o.cancelledAt = new Date();
        await tx
          .update(orders)
          .set({ cancelledAt: o.cancelledAt })
          .where(eq(orders.id, o.id));
      }
      return details(tx, o);
    }
    if (name === "clear") {
      await tx.delete(groups).where(eq(groups.userId, uid));
      await tx.delete(carts).where(eq(carts.userId, uid));
      await invalidate(tx, uid);
      return (await snapshot(tx, p, false)).summary;
    }
    if (name === "add_to_cart") {
      const f = tools.add_to_cart.parse(raw);
      let [c] = await tx.select().from(carts).where(eq(carts.userId, uid));
      await invalidate(tx, uid);
      if (f.quantity === 0) {
        check(c && !guest, "EMPTY", "Cart is empty.");
        await tx
          .delete(cartItems)
          .where(
            and(eq(cartItems.cartId, c.id), eq(cartItems.dishId, f.dish_id)),
          );
        const { summary } = await snapshot(tx, p, false);
        if (!summary.items.length) {
          await tx.delete(groups).where(eq(groups.userId, uid));
          await tx.delete(carts).where(eq(carts.id, c.id));
        }
        return (await snapshot(tx, p, false)).summary;
      }
      const [d] = await tx
        .select()
        .from(dishes)
        .where(eq(dishes.id, f.dish_id))
        .for("share");
      check(d, "NOT_FOUND", "Unknown dish.");
      const old = restrictions.parse(c?.restrictions ?? {});
      const prior = c?.requestBudget;
      const budget = Math.min(prior ?? Infinity, f.max_total ?? Infinity);
      const eta = Math.min(old.max_eta ?? Infinity, f.max_eta ?? Infinity);
      const rank = ["jain", "veg", "eggetarian", "nonveg"];
      const diet = [old.diet, f.diet]
        .filter(Boolean)
        .sort((a, b) => rank.indexOf(a!) - rank.indexOf(b!))[0];
      const constraints = {
        requestBudget: isFinite(budget) ? budget : null,
        restrictions: {
          diet,
          exclude: [...new Set([...(old.exclude ?? []), ...(f.exclude ?? [])])],
          max_eta: isFinite(eta) ? eta : undefined,
        },
      };
      if (f.replace_cart && !guest) {
        await tx.delete(groups).where(eq(groups.userId, uid));
        await tx.delete(carts).where(eq(carts.userId, uid));
      }
      if (!c || (f.replace_cart && !guest)) {
        [c] = await tx
          .insert(carts)
          .values({
            userId: uid,
            restaurantId: d.restaurant_id,
            ...constraints,
          })
          .returning();
      } else {
        check(
          c.restaurantId === d.restaurant_id,
          "DIFFERENT_RESTAURANT",
          "Cart belongs to another restaurant.",
          "Ask before replacing the cart.",
        );
        await tx.update(carts).set(constraints).where(eq(carts.id, c.id));
      }
      const [line] = await tx
        .select()
        .from(cartItems)
        .where(and(eq(cartItems.cartId, c.id), eq(cartItems.dishId, d.id)));
      const members = guests.parse(line?.members ?? null);
      if (guest) members.push(guest.person);
      const quantity = f.quantity + (guest ? (line?.quantity ?? 0) : 0);
      check(
        quantity <= 100 && members.length <= 50,
        "LIMIT",
        "Group limit reached.",
      );
      const values = { quantity, members };
      await tx
        .insert(cartItems)
        .values({ cartId: c.id, dishId: d.id, ...values })
        .onConflictDoUpdate({
          target: [cartItems.cartId, cartItems.dishId],
          set: values,
        });
      return (await snapshot(tx, p, true)).summary;
    }
    const { summary, hash, receipt } = await snapshot(
      tx,
      p,
      name !== "view_cart",
    );
    if (name === "view_cart") return summary;
    check(summary.items.length, "EMPTY", "Your basket is empty.");
    if (name === "preview_order") {
      await invalidate(tx, uid);
      const [preview] = await tx
        .insert(confirmations)
        .values({
          userId: uid,
          total: summary.total,
          cartHash: hash,
          receipt,
          expiresAt: new Date(Date.now() + 300000),
        })
        .returning();
      return {
        ...summary,
        address: p.address,
        confirmation_id: preview.id,
        expires_at: preview.expiresAt.toISOString(),
        extra_confirmation: summary.total > 2000,
        over_budget: summary.total > p.budget,
        safety_receipt: receipt,
      };
    }
    const f = tools.place_order.parse(raw);
    check(
      summary.total <= p.budget || f.approve_budget,
      "BUDGET",
      "Explicit approval required above your default budget.",
    );
    check(
      summary.total <= 2000 || f.confirm_high_value,
      "HIGH_VALUE",
      "Ask for a second confirmation above ₹2,000.",
    );
    const [used] = await tx
      .update(confirmations)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(confirmations.id, f.confirmation_id),
          eq(confirmations.userId, uid),
          eq(confirmations.cartHash, hash),
          eq(confirmations.total, summary.total),
          isNull(confirmations.usedAt),
          sql`${confirmations.expiresAt}>clock_timestamp()`,
        ),
      )
      .returning();
    check(
      used,
      "INVALID_CONFIRMATION",
      "Confirmation expired, changed or already used.",
      "Preview this cart again.",
    );
    const [order] = await tx
      .insert(orders)
      .values({
        userId: uid,
        confirmationId: used.id,
        receipt: used.receipt,
        restaurantId: summary.restaurant_id,
        address: p.address,
        total: summary.total,
        etaMinutes: summary.eta_minutes,
      })
      .returning();
    const lines = await tx
      .select()
      .from(cartItems)
      .innerJoin(carts, eq(cartItems.cartId, carts.id))
      .where(eq(carts.userId, uid));
    await tx
      .insert(orderItems)
      .values(
        summary.items.map((i) => ({
          orderId: order.id,
          dishId: i.dish_id,
          name: i.name,
          unitPrice: i.price,
          quantity: i.quantity,
          members: lines.find((x) => x.cart_items.dishId === i.dish_id)
            ?.cart_items.members,
        })),
      );
    await tx.delete(carts).where(eq(carts.userId, uid));
    await tx.delete(groups).where(eq(groups.userId, uid));
    return details(tx, order);
  });
}
export async function execute<K extends Tool>(
  uid: string,
  name: K,
  args: unknown,
): Promise<Result<K>> {
  const data = await run(uid, name, tools[name].parse(args));
  return results[name].parse(data) as Result<K>;
}
export async function edit(
  uid: string,
  op: "clear" | "reorder",
  args: unknown,
) {
  return results.view_cart.parse(await run(uid, op, args));
}
export async function share(uid: string, remove = false) {
  if (remove) {
    await db().delete(groups).where(eq(groups.userId, uid));
    return { ok: true };
  }
  const key = randomBytes(24).toString("base64url"),
    hash = digest(key),
    expiresAt = new Date(Date.now() + 3600000);
  await db()
    .insert(groups)
    .values({ userId: uid, hash, expiresAt })
    .onConflictDoUpdate({ target: groups.userId, set: { hash, expiresAt } });
  return { key, expiresAt };
}
export async function join(key: string, body: unknown) {
  const hash = digest(key);
  const [g] = await db()
    .select()
    .from(groups)
    .where(and(eq(groups.hash, hash), gt(groups.expiresAt, new Date())));
  check(g, "EXPIRED", "Group link expired or revoked.");
  const { person, dish_id } = z
    .strictObject({ person: member, dish_id: z.string().optional() })
    .parse(body);
  if (dish_id) {
    await run(
      g.userId,
      "add_to_cart",
      { dish_id, quantity: 1 },
      { hash, person },
    );
    return { ok: true };
  }
  const cart = await execute(g.userId, "view_cart", {});
  check(cart.restaurant_id, "EMPTY", "Wait for the host to add a dish.");
  const menu = await execute(g.userId, "get_menu", {
    restaurant_id: cart.restaurant_id,
    diet: person.diet,
    exclude: person.allergens,
  });
  return {
    name: menu.name,
    dishes: menu.dishes
      .filter((d) => !d.blocked_reason)
      .map((d) => ({
        id: d.id,
        name: d.name,
        price: d.price,
        allergens: d.allergens,
      })),
  };
}
