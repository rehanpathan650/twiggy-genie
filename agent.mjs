import { execute } from "./commerce.mjs";
export function reply(u, text, trace) {
  const call = (name, args = {}) => {
    trace.push(name);
    return execute(u, name, args);
  };
  const t = text.trim().toLowerCase();
  const { items } = call("view_cart");
  if (/^(yes|haan|confirm|yes please)[.!]?$/.test(t)) {
    const a = u.pending;
    if (!a || a.confirmation_id !== u.chatId)
      return "What would you like to preview first?";
    if (a.extra_confirmation && !u.second) {
      u.second = true;
      return (
        "This costs ₹" + a.total + ", above ₹2,000. Say yes again to place it."
      );
    }
    return (
      "Order placed! " +
      call("place_order", {
        confirmation_id: a.confirmation_id,
        confirm_high_value: !!u.second,
      }).order_id
    );
  }
  u.chatId = null;
  u.second = false;
  if (/^(clear|no|empty)/.test(t)) {
    call("clear_cart");
    u.filters = {};
    return "Cart cleared.";
  }
  if (/track|status|cancel/.test(t))
    return call(
      t.includes("cancel") ? "cancel_order" : "track_order",
    ).status.replaceAll("_", " ");
  const preview = () => {
    const a = call("preview_order");
    u.chatId = a.confirmation_id;
    return (
      a.items.map((d) => d.quantity + " × " + d.name).join(", ") +
      " · ₹" +
      a.total +
      " · " +
      a.eta_minutes +
      " min to " +
      a.address +
      ". Place this order? Say yes to confirm."
    );
  };
  if (/checkout|preview|place order/.test(t) && items.length) return preview();
  const edit = /make it|swap|less spicy|instead/.test(t);
  if (edit && items.length !== 1) return "Which dish would you like to change?";
  const q = Number(
    t.match(/(?:order |make it |for |^)(\d+)\b/)?.[1] ||
      (/\btwo\b|\bdo\b/.test(t) ? 2 : edit ? items[0].quantity : 1),
  );
  const old = items[0];
  const f = { ...(u.filters || {}) };
  const cap = t.match(/(?:under|below|budget|within|less than)\s*₹?(\d+)/);
  if (cap) f.limit = +cap[1] - (/under|below|less than/.test(cap[0]) ? 1 : 0);
  const { limit = u.profile.budget, ...filters } = f;
  filters.max_price = Math.floor(
    (Math.min(limit, u.profile.budget) -
      (edit ? 0 : items.reduce((s, d) => s + d.quantity * d.price, 0))) /
      q,
  );
  if (/\bveg(etarian)?\b/.test(t) && !t.includes("non")) filters.veg = true;
  if (t.includes("jain")) filters.jain = true;
  const mins = t.match(/(\d+)\s*min/);
  if (mins) filters.max_eta = +mins[1];
  filters.exclude = [
    ...new Set([
      ...(filters.exclude || []),
      ...Array.from(
        t.matchAll(
          /(?:no |without |allergic to )?(peanut|tree nut|gluten|dairy|soy|shellfish|milk|nuts|egg)(?:s)?(?:[ -]free)?\b/g,
        ),
      )
        .filter((m) => m[0] !== m[1] || m[1] === "nuts")
        .map((m) => m[1]),
    ]),
  ];
  if (/less spicy|mild/.test(t)) {
    filters.max_spice = edit ? old.spice_level - 1 : 2;
    delete filters.min_spice;
  } else if (/spicy|teekha|tikha/.test(t)) filters.min_spice = 4;
  const query = t
    .match(
      /(?:chicken|paneer|egg|veg dum) biryani|egg fried rice|prawn curry|masala dosa|butter chicken|dosa|idli|paneer|chicken|noodles|salad|rice|thali|brownie|jamun|pav bhaji|pizza|burger|pasta|from [\w ]+ \d+/,
    )?.[0]
    ?.replace(/^from /, "");
  const cuisine = t.match(
    /chinese|dessert|south indian|north indian|biryani|healthy|street food|seafood/,
  )?.[0];
  const usual = t.includes("usual");
  if (
    !edit &&
    !usual &&
    !query &&
    !cuisine &&
    !/spicy|lunch|dinner|breakfast|food|jain|teekha|tikha|suggest/.test(t)
  )
    return "Which dish or cuisine sounds good?";
  if (!edit || !t.includes("less spicy")) filters.query = query;
  filters.cuisine = cuisine;
  const saved = { ...filters, limit };
  delete saved.max_price;
  delete saved.query;
  delete saved.cuisine;
  const repeat = usual
    ? call("track_order").items[0]
    : edit && t.includes("make it")
      ? old
      : null;
  let choice;
  for (const r of call("search_restaurants", filters).restaurants) {
    if (repeat && r.id !== repeat.restaurant_id) continue;
    if (!edit && old && old.restaurant_id !== r.id) continue;
    choice = call("get_menu", { ...filters, restaurant_id: r.id })
      .dishes.filter((d) =>
        repeat ? d.id === repeat.id : !edit || d.id !== old.id,
      )
      .sort((a, b) => b.rating - a.rating)[0];
    if (choice) break;
  }
  if (!choice)
    return "No match within your preferences and budget. Would you like another dish?";
  call("add_to_cart", { dish_id: choice.id, quantity: q, replace_cart: edit });
  u.filters = saved;
  return preview();
}
