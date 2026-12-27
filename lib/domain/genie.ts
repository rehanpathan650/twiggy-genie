import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { recommendations } from "./personal";
import { db, getProfile } from "./accounts";
import { conversations } from "./schema";
import { localClient, problem, type Trace } from "../mcp";
import { parse, interpret, type Usage } from "./intent";
import { type Result, type Filters, check } from "./rules";

export type Turn = {
  text: string;
  reply: string;
  trace: Trace[];
  usage: Usage[];
  kind: string;
  preview?: Result<"preview_order">;
  order?: Result<"track_order">;
  matches?: Result<"search_restaurants">;
  dish?: Result<"get_menu">["dishes"][number];
};
type State = {
  filters?: Filters;
  approval?: string;
  second?: boolean;
  previous?: string;
};
export const chatInput = z.strictObject({
  id: z.uuid().optional(),
  text: z.string().trim().min(1).max(500),
  choice: z.int().min(0).max(2).optional(),
});
export async function threads(userId: string) {
  return db()
    .select({ id: conversations.id, title: conversations.title })
    .from(conversations)
    .where(eq(conversations.userId, userId))
    .orderBy(desc(conversations.updated))
    .limit(30);
}
export async function thread(userId: string, id: string) {
  const [row] = await db()
    .select()
    .from(conversations)
    .where(
      and(
        eq(conversations.userId, userId),
        eq(conversations.id, z.uuid().parse(id)),
      ),
    );
  check(row, "MISSING", "Conversation unavailable.");
  return row;
}
export async function chat(userId: string, input: z.infer<typeof chatInput>) {
  const { id, text, choice } = input;
  const row = id ? await thread(userId, id) : null;
  const messages = (row?.messages ?? []) as Turn[];
  const last = messages.at(-1);
  const state = (row?.state ?? {}) as State;
  const t = text.toLowerCase().trim();
  const turn: Turn = { text, reply: "", trace: [], usage: [], kind: "clarify" };
  const { call, close } = await localClient(userId, turn.trace);
  async function preview() {
    const a = await call("preview_order");
    turn.preview = a;
    state.approval = a.confirmation_id;
    state.second = false;
    turn.kind = "preview";
    return (
      a.items.map((i) => i.quantity + " × " + i.name).join(", ") +
      " · ₹" +
      a.total +
      " · " +
      a.eta_minutes +
      " min. " +
      a.warnings.join(" ") +
      " Place this order?"
    );
  }
  async function respond() {
    if (/^(yes|haan|han|confirm|yes please|yes confirm)[.!]?$/.test(t)) {
      const a = last?.preview;
      if (!a || !state.approval || state.approval !== a.confirmation_id)
        return "Which basket would you like to preview first?";
      if (a.extra_confirmation && !state.second) {
        state.second = true;
        turn.preview = a;
        turn.kind = "second";
        return (
          "The total is ₹" +
          a.total +
          ", above ₹2,000. Confirm a second time to place it?"
        );
      }
      turn.order = await call("place_order", {
        confirmation_id: state.approval,
        approve_budget: true,
        confirm_high_value: !!state.second,
      });
      state.filters = undefined;
      state.approval = undefined;
      turn.kind = "placed";
      return "Order placed. Your order ID is " + turn.order.order_id + ".";
    }
    state.approval = undefined;
    state.second = false;
    if (/^(no|stop|nahi|never mind)$/.test(t)) {
      turn.kind = "declined";
      return "Nothing placed. Your cart is unchanged.";
    }
    if (/^(track|status|where is|cancel)/.test(t)) {
      const latest = await call("track_order");
      turn.order = t.startsWith("cancel")
        ? await call("cancel_order", { order_id: latest.order_id })
        : latest;
      turn.kind = "tracking";
      return turn.order.status.replaceAll("_", " ").toLowerCase() + ".";
    }
    const cart = await call("view_cart");
    if (/^(preview|check ?out|view cart|place order)/.test(t))
      return cart.items.length ? preview() : "What would you like to add?";
    const edit =
      /make it|swap|replace|instead|less spicy|remove|kam teekha/.test(t);
    const prior =
      cart.items.find((i) =>
        i.name
          .toLowerCase()
          .split(" ")
          .some((w) => w.length > 3 && t.includes(w)),
      ) ?? (cart.items.length === 1 ? cart.items[0] : null);
    if (edit && !prior) return "Which dish would you like to change?";
    if (t.startsWith("remove") && prior) {
      const c = await call("add_to_cart", {
        dish_id: prior.dish_id,
        quantity: 0,
      });
      if (c.items.length) return preview();
      state.filters = undefined;
      turn.kind = "removed";
      return "Removed. Your cart is empty.";
    }
    if (
      /^(add that|add it|that one)[.!]?$/.test(t) &&
      last?.kind === "results" &&
      last.dish
    ) {
      const limits = state.filters ?? {};
      await call("add_to_cart", {
        dish_id: last.dish.id,
        quantity: limits.quantity ?? 1,
        max_total: limits.max_total,
        max_eta: limits.max_eta,
        exclude: limits.exclude,
        diet: limits.diet,
      });
      return preview();
    }
    const parsed = parse(t);
    let f: Filters = { ...state.filters, ...parsed };
    f.exclude = [
      ...new Set([
        ...(state.filters?.exclude ?? []),
        ...(parsed.exclude ?? []),
      ]),
    ];
    if (!edit && choice === undefined && last?.kind !== "no-match") {
      delete f.query;
      delete f.cuisine;
      delete f.quantity;
      const previousExclusions = f.exclude;
      Object.assign(f, parsed);
      f.exclude = previousExclusions;
    }
    if (choice !== undefined) {
      const option = last?.matches?.relaxations[choice];
      check(option, "MISSING", "Search again for current options.");
      f = {
        ...state.filters,
        [option.field]: option.value === "" ? undefined : option.value,
      };
    } else if (/less spicy|kam teekha/.test(t) && prior) {
      delete f.query;
      delete f.min_spice;
      if (!prior.spice_level)
        return "This is already at spice level zero. Would you like a different dish?";
      f.max_spice = prior.spice_level - 1;
    }
    const usual = /usual|repeat my order/.test(t);
    const personal =
      usual || /^(recommend|suggest|my favou?rites|what should i)/.test(t);
    const person = personal ? await getProfile(userId) : null;
    const memory = person ? await recommendations(userId, person) : null;
    const familiar = memory?.picks
      .filter((x) => x.repeats > 0)
      .sort((a, b) => b.repeats - a.repeats)[0];
    if (usual && !familiar)
      return "I don’t have an available usual within your budget. Would you like suggestions instead?";
    if (
      usual &&
      (f.query || f.cuisine || f.min_spice || f.max_spice !== undefined)
    )
      return "Do you want your usual dish or a new match for these preferences?";
    const repeat = usual
      ? {
          dish_id: familiar!.id,
          quantity:
            memory?.history.find((x) => x.dish_id === familiar!.id)?.quantity ??
            1,
        }
      : prior && /make it/.test(t)
        ? prior
        : null;
    const count =
      f.quantity ?? (edit ? prior?.quantity : repeat?.quantity) ?? 1;
    if (count < 1 || count > 100) return "How many servings, from 1 to 100?";
    if (
      /\b(allerg\w*|without|free of|avoid|no |nahi)/.test(t) &&
      !parsed.exclude?.length &&
      choice === undefined
    )
      return "Which menu allergen should I exclude?";
    if (
      !edit &&
      !personal &&
      choice === undefined &&
      !parsed.query &&
      !parsed.cuisine &&
      !/spicy|lunch|dinner|breakfast|food|jain|teekha|tikha|suggest|something under|veg under|veg dish|vegetarian|low budget|snack|healthy|kuch|khana|mild|recommend|savoury|crunchy/.test(
        t,
      )
    ) {
      if (/nice|anything|something good|^hi$|^hello$/.test(t))
        return "Which dish or cuisine sounds good?";
      const hint = await interpret(userId, text, turn.usage);
      if (!hint || hint.ambiguous || (!hint.query && !hint.cuisine))
        return "Which dish or cuisine would you like?";
      if (hint.query) f.query = hint.query;
      if (hint.cuisine) f.cuisine = hint.cuisine;
    }
    if (memory && person && !f.max_total) f.max_total = person.budget;
    f.quantity = count;
    state.filters = f;
    if (edit && prior && prior.members.length && !repeat)
      return "This is a group dish. Which individual dish would you like to edit instead?";
    if (edit && cart.items.length > 1 && !repeat)
      return "Please remove the item first so the rest of the basket stays intact. Which dish should I remove?";
    const constraint = {
      max_total: f.max_total,
      max_eta: f.max_eta,
      exclude: f.exclude,
      diet: f.diet,
    };
    if (repeat) {
      await call("add_to_cart", {
        ...constraint,
        dish_id: repeat.dish_id,
        quantity: count,
      });
      return preview();
    }
    const matches = await call("search_restaurants", f);
    if (memory) {
      const scored = new Map(memory.picks.map((x) => [x.id, x.score]));
      matches.restaurants.sort(
        (a, b) =>
          (scored.get(b.best_dish) ?? -100) - (scored.get(a.best_dish) ?? -100),
      );
    }
    turn.matches = matches;
    const restaurant = matches.restaurants.find(
      (r) => !cart.restaurant_id || edit || r.id === cart.restaurant_id,
    );
    if (!restaurant) {
      turn.kind = "no-match";
      return matches.relaxations.length
        ? "No exact match. Would you like to change one of these limits?"
        : matches.restaurants.length
          ? "These are from another kitchen. Would you like to clear your basket first?"
          : "I found no matching dish within these constraints. Which other dish should I look for?";
    }
    if (
      cart.restaurant_id &&
      edit &&
      cart.restaurant_id !== restaurant.id &&
      !/replace (my |the )?(cart|basket)/.test(t)
    )
      return "A match is available at another restaurant. Would you like to replace the basket?";
    const menu = await call("get_menu", { restaurant_id: restaurant.id, ...f });
    const dish = menu.dishes.find(
      (d) => d.id === restaurant.best_dish && !d.blocked_reason,
    );
    check(dish, "MISSING", "Menu changed. Please search again.");
    turn.dish = dish;
    if (personal || /^(show|list|browse|find|search|suggest)/.test(t)) {
      turn.kind = "results";
      const pick = memory?.picks.find((x) => x.id === dish.id);
      return (
        dish.name +
        " at " +
        menu.name +
        " · ₹" +
        dish.price +
        (pick ? " · " + pick.reason : "") +
        ". Say “add that” to preview it."
      );
    }
    await call("add_to_cart", {
      ...constraint,
      dish_id: dish.id,
      quantity: count,
      replace_cart: edit,
    });
    return (
      "I chose the highest-rated match at " +
      menu.name +
      ". " +
      (await preview())
    );
  }
  try {
    turn.reply = await respond();
  } catch (e) {
    const p = problem(e);
    turn.kind = "blocked";
    turn.reply = p.message + " " + p.suggestion;
  } finally {
    await close();
  }
  const data = {
    userId,
    title: row?.title ?? text.slice(0, 60),
    messages: [...messages, turn].slice(-30),
    state,
    updated: new Date(),
  };
  const [saved] = row
    ? await db()
        .update(conversations)
        .set(data)
        .where(
          and(eq(conversations.userId, userId), eq(conversations.id, row.id)),
        )
        .returning({ id: conversations.id })
    : await db()
        .insert(conversations)
        .values(data)
        .returning({ id: conversations.id });
  return { id: saved.id, turn };
}
