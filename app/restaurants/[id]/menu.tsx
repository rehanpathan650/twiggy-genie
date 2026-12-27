"use client";
import { useState } from "react";
import Link from "next/link";
import { Cart, useCart } from "../../shop";
import { Button } from "../../ui";
import type { Result } from "../../../lib/domain/rules";
import { HeartButton, Visit } from "../../personal";
type Props = { saved: string[]; menu: Result<"get_menu">; signed: boolean };
export default function Menu(props: Props) {
  return props.signed ? <WithCart {...props} /> : <MenuBody {...props} />;
}
function WithCart(props: Props) {
  const basket = useCart();
  return <MenuBody {...props} basket={basket} />;
}
function MenuBody({
  menu: m,
  saved,
  signed,
  basket,
}: Props & { basket?: ReturnType<typeof useCart> }) {
  const [filter, choose] = useState("All");
  const items = m.dishes.filter(
    (d) =>
      filter === "All" ||
      (filter === "Veg" && d.veg_type === "veg") ||
      (filter === "Jain" && d.jain_friendly) ||
      (filter === "Mild" && d.spice_level <= 2) ||
      (filter === "Spicy" && d.spice_level >= 4),
  );
  return (
    <div className="stack hasBasket">
      <Link className="textLink" href="/restaurants">
        ← Restaurants
      </Link>
      <section className="card tint stack">
        <div className="between">
          <h1>{m.name}</h1>
          {signed && (
            <>
              <Visit id={m.restaurant_id} />
              <HeartButton
                id={m.restaurant_id}
                name={m.name}
                saved={saved.includes(m.restaurant_id)}
              />
            </>
          )}
        </div>
        <p>
          {m.cuisine} · ★ {m.rating} · {m.is_open ? "Open" : "Closed"} ·{" "}
          {m.open_hours} IST
        </p>
      </section>
      <div className="split">
        <div className="stack">
          <div className="choices">
            {["All", "Veg", "Jain", "Mild", "Spicy"].map((c) => (
              <button
                type="button"
                key={c}
                aria-pressed={filter === c}
                onClick={() => choose(c)}
                className="chip"
              >
                {c}
              </button>
            ))}
          </div>
          {!items.length && <p>No dishes in this category.</p>}
          {items.map((d) => {
            const count =
              basket?.cart?.items.find((i) => i.dish_id === d.id)?.quantity ??
              0;
            return (
              <article id={d.id} key={d.id} className="between dish">
                <div className="stack gap-2">
                  <small className="row">
                    <span className={"vegMark " + d.veg_type} />
                    {d.veg_type} · Spice {d.spice_level}/5
                  </small>
                  <div className="row">
                    <h3>{d.name}</h3>
                    {signed && (
                      <HeartButton
                        id={d.id}
                        name={d.name}
                        saved={saved.includes(d.id)}
                      />
                    )}
                  </div>
                  <p className="small">
                    ₹{d.price} · {d.prep_minutes} min prep · {d.eta_minutes} min
                    total
                  </p>
                  <small>
                    Allergens: {d.allergens.join(", ") || "None listed"}
                  </small>
                  {d.blocked_reason && (
                    <span className="blocked">{d.blocked_reason}</span>
                  )}
                </div>
                {basket ? (
                  <Button
                    disabled={!!d.blocked_reason || !basket.cart}
                    variant="outline"
                    aria-label={"Add " + d.name}
                    onClick={() => {
                      const replace =
                        !!basket.cart?.items.length &&
                        basket.cart.restaurant_id !== m.restaurant_id;
                      if (
                        !replace ||
                        confirm(
                          "Replace the current basket with this restaurant?",
                        )
                      )
                        basket.change(d.id, count + 1, replace);
                    }}
                  >
                    {count ? count + " +" : "Add"}
                  </Button>
                ) : (
                  <Link
                    className="textLink"
                    href={"/login?next=/restaurants/" + m.restaurant_id}
                  >
                    Log in
                  </Link>
                )}
              </article>
            );
          })}
        </div>
        {basket ? (
          <Cart basket={basket} />
        ) : (
          <aside className="card stack">
            <h3>Personalise this menu</h3>
            <p>Log in to check dishes against your saved preferences.</p>
            <Link
              className="btn primary"
              href={"/login?next=/restaurants/" + m.restaurant_id}
            >
              Log in
            </Link>
          </aside>
        )}
      </div>
    </div>
  );
}
