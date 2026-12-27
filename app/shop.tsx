"use client";
import { Sheet } from "./sheet";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ShieldCheck,
  Minus,
  Plus,
  ShoppingBag,
  ArrowRight,
  Check,
  Clock3,
} from "lucide-react";
import { post, message } from "./request";
import { Button } from "./ui";
import type { Tool, Result } from "../lib/domain/rules";
export const api = <K extends Tool>(
  key: K,
  args: object = {},
): Promise<Result<K>> => post("commerce/" + key, args);
export function useCart() {
  const [cart, set] = useState<Result<"view_cart">>(),
    [error, fail] = useState("");
  const refresh = useCallback(async () => {
    try {
      set(await api("view_cart"));
      fail("");
    } catch (e) {
      fail(message(e));
    }
  }, []);
  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);
  async function change(id: string, n: number, replace = false) {
    try {
      set(
        await api("add_to_cart", {
          dish_id: id,
          quantity: n,
          replace_cart: replace,
        }),
      );
      fail("");
    } catch (e) {
      fail(message(e));
    }
  }
  return { cart, error, change, refresh };
}
export type Basket = ReturnType<typeof useCart>;
export function Lines({
  cart,
  edit,
}: {
  cart: Pick<Result<"view_cart">, "items">;
  edit?: Basket["change"];
}) {
  return (
    <div className="stack">
      <AnimatePresence initial={false}>
        {cart.items.map((i) => (
          <motion.div
            transition={{ duration: 0.2, ease: "easeOut" }}
            key={i.dish_id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="stack gap-2"
          >
            <div className="between">
              <strong>
                {!edit && i.quantity + " × "}
                {i.name}
              </strong>
              <b>₹{i.quantity * i.price}</b>
            </div>
            {!!i.members.length && <small>{i.members.join(", ")}</small>}
            {edit && (
              <div className="row">
                <button
                  type="button"
                  className="icon outlineBtn"
                  aria-label={"Decrease " + i.name}
                  onClick={() => edit(i.dish_id, i.quantity - 1)}
                >
                  <Minus />
                </button>
                {i.quantity}
                <button
                  type="button"
                  className="icon outlineBtn"
                  aria-label={"Increase " + i.name}
                  onClick={() => edit(i.dish_id, i.quantity + 1)}
                >
                  <Plus />
                </button>
              </div>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
export function Cart({ basket }: { basket: Basket }) {
  const { cart, change, error, refresh } = basket;
  const [share, setShare] = useState(""),
    [status, say] = useState("");
  const panel = (
    <div className="stack">
      {error && <p role="alert">{error}</p>}
      {!cart ? (
        <Button variant="outline" onClick={refresh}>
          Refresh basket
        </Button>
      ) : !cart.items.length ? (
        <div className="empty">
          <ShoppingBag size={32} />
          <p>Your basket is empty.</p>
          <Link href="/restaurants" className="textLink">
            Explore menus
          </Link>
        </div>
      ) : (
        <>
          <b>{cart.restaurant}</b>
          <Lines cart={cart} edit={change} />
          <hr />
          <div className="between">
            <span>Subtotal</span>₹{cart.total}
          </div>
          <div className="between">
            <strong>Total</strong>
            <motion.h2 key={cart.total} initial={{ y: 5 }} animate={{ y: 0 }}>
              ₹{cart.total}
            </motion.h2>
          </div>
          <p className="small">
            {cart.eta_minutes} min · ₹{cart.request_budget ?? cart.budget}{" "}
            budget
          </p>
          {cart.warnings.map((s) => (
            <p key={s}>{s}</p>
          ))}
          <Link className="btn primary" href="/checkout">
            Review order <ArrowRight size={18} />
          </Link>
          <Button
            variant="ghost"
            onClick={async () => {
              try {
                await post("commerce/clear", {});
                await refresh();
              } catch (e) {
                say(message(e));
              }
            }}
          >
            Clear basket
          </Button>
        </>
      )}
      {cart && (
        <details>
          <summary className="textLink cursor-pointer">Group order</summary>
          <p className="small mb-4">
            Anyone with this link can add a serving from your kitchen for one
            hour. Only you can check out. A new link replaces the old one.
          </p>
          <Button
            variant="outline"
            disabled={!cart.items.length}
            onClick={async () => {
              try {
                const data = await post("commerce/share", {});
                setShare(location.origin + "/group#" + data.key);
                say("Link created. Share it privately.");
              } catch (e) {
                say(message(e));
              }
            }}
          >
            Create link
          </Button>
          {share && (
            <input
              aria-label="Private group link"
              readOnly
              value={share}
              onFocus={(e) => e.target.select()}
            />
          )}
          <Button
            variant="ghost"
            onClick={async () => {
              try {
                await post("commerce/unshare", {});
                setShare("");
                say("Link revoked.");
              } catch (e) {
                say(message(e));
              }
            }}
          >
            Revoke link
          </Button>
        </details>
      )}
      <p role="status">{status}</p>
    </div>
  );
  return (
    <>
      <aside className="card side stack">
        <h2>Your basket</h2>
        {panel}
      </aside>
      <div className="cartDock">
        <Sheet title="Your basket" label={"Basket · ₹" + (cart?.total ?? 0)}>
          {panel}
        </Sheet>
        {error && <small role="alert">{error}</small>}
      </div>
    </>
  );
}
export function Receipt({
  data,
}: {
  data: Result<"preview_order">["safety_receipt"];
}) {
  return (
    <details className="card receipt">
      <summary className="row cursor-pointer min-h-11">
        <ShieldCheck /> Safety Receipt
      </summary>
      {data.checks.map((c) => (
        <div className="py-3 border-t" key={c.item + c.rule}>
          <strong>
            {c.item} · {c.rule}
          </strong>{" "}
          · {c.outcome}
          <p className="small">{c.fields}</p>
        </div>
      ))}
      {data.warnings.map((w) => (
        <p className="small" key={w}>
          {w}
        </p>
      ))}
    </details>
  );
}
import { Places } from "./personal";
export function Checkout({
  places,
}: {
  places: React.ComponentProps<typeof Places>["places"];
}) {
  const [preview, set] = useState<Result<"preview_order">>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [extra, ask] = useState(false),
    [time, tick] = useState(Date.now());
  const router = useRouter();
  const load = useCallback(async () => {
    wait(true);
    fail("");
    ask(false);
    try {
      set(await api("preview_order"));
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [load]);
  const left = preview
    ? Math.max(0, Math.ceil((Date.parse(preview.expires_at) - time) / 1000))
    : 0;
  async function submit() {
    if (!preview) return;
    if (preview.extra_confirmation && !extra) {
      ask(true);
      return;
    }
    wait(true);
    try {
      const o = await api("place_order", {
        confirmation_id: preview.confirmation_id,
        approve_budget: true,
        confirm_high_value: extra,
      });
      router.replace("/orders/" + o.order_id);
    } catch (e) {
      fail(message(e));
      wait(false);
    }
  }
  return (
    <div className="stack">
      <Link className="textLink" href="/genie">
        ← Back to Genie
      </Link>
      <h1>Review your order</h1>
      {error && (
        <div role="alert" className="card stack">
          {error}
          <Link href="/orders">Check order history</Link>
          <Button onClick={load}>Refresh preview</Button>
        </div>
      )}
      {!error && !preview && (
        <div
          className="skeleton"
          role="status"
          aria-label="Preparing preview"
        />
      )}
      {preview && !error && (
        <div className="split">
          <div className="stack">
            <section className="card stack">
              <div className="between">
                <h3>Delivering to</h3>
                <Link className="textLink" href="/profile">
                  Edit
                </Link>
              </div>
              {preview.address}
              <Places places={places} checkout />
            </section>
            <section className="card stack">
              <h2>{preview.restaurant}</h2>
              <Lines cart={preview} />
            </section>
            <Receipt data={preview.safety_receipt} />
          </div>
          <aside className="card stack">
            <h2>Order summary</h2>
            <p>Simulated delivery · No payment</p>
            <div className="between">
              <b>Total</b>
              <h2>₹{preview.total}</h2>
            </div>
            <p className="row">
              <Clock3 size={18} />
              {preview.eta_minutes} min delivery estimate
            </p>
            {preview.warnings.map((x) => (
              <strong key={x}>{x}</strong>
            ))}
            <p>
              {left
                ? "Preview expires in " +
                  Math.floor(left / 60) +
                  ":" +
                  String(left % 60).padStart(2, "0")
                : "Preview expired"}
            </p>
            {left ? (
              <Button disabled={busy} onClick={submit}>
                {extra
                  ? "Confirm again · ₹" + preview.total
                  : preview.over_budget
                    ? "Approve ₹" + preview.total + " above budget"
                    : "Confirm order"}
              </Button>
            ) : (
              <Button onClick={load}>Refresh preview</Button>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
export type Purchase = Result<"track_order">;
export function useTracking(id?: string) {
  const [order, set] = useState<Purchase>(),
    [error, fail] = useState("");
  useEffect(() => {
    if (!id) return;
    const stop = new AbortController();
    async function watch() {
      while (!stop.signal.aborted) {
        try {
          const r = await fetch("/api/commerce/events", {
            method: "POST",
            body: JSON.stringify({ order_id: id }),
            headers: { "Content-Type": "application/json" },
            signal: stop.signal,
          });
          if (!r.ok || !r.body) {
            fail("Order not available.");
            return;
          }
          let buffer = "";
          const reader = r.body
            .pipeThrough(new TextDecoderStream())
            .getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const parts = (buffer + value).split("\n\n");
            buffer = parts.pop()!;
            for (const part of parts) {
              const o: Purchase = JSON.parse(part.slice(6));
              set(o);
              fail("");
              if (["CANCELLED", "DELIVERED"].includes(o.status)) return;
            }
          }
        } catch {
          if (!stop.signal.aborted) fail("Reconnecting…");
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    watch();
    return () => stop.abort();
  }, [id]);
  return { order: order?.order_id === id ? order : undefined, error };
}
export function OrderDetail({ id }: { id: string }) {
  const { order: o, error } = useTracking(id);
  const [notice, say] = useState("");
  const router = useRouter();
  if (!o)
    return error ? (
      <div className="empty">
        {error}
        <Link className="btn primary" href="/orders">
          All orders
        </Link>
      </div>
    ) : (
      <div className="skeleton" />
    );
  const stages = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
  ];
  return (
    <div className="stack">
      <Link href="/orders" className="textLink">
        ← All orders
      </Link>
      <h1>{o.restaurant}</h1>
      <section className="card tint stack" aria-live="polite">
        <h2 className="capitalize">
          {o.status.toLowerCase().replaceAll("_", " ")}
        </h2>
        <p>Simulated order · {o.eta_minutes} min delivery estimate</p>
        {o.status !== "CANCELLED" && (
          <ol className="timeline">
            {stages.map((s, i) => (
              <motion.li
                transition={{ duration: 0.2, ease: "easeOut" }}
                key={s}
                animate={{ opacity: i <= stages.indexOf(o.status) ? 1 : 0.8 }}
                className={i <= stages.indexOf(o.status) ? "done" : ""}
              >
                <Check size={20} />
                {s.toLowerCase().replaceAll("_", " ")}
              </motion.li>
            ))}
          </ol>
        )}
      </section>
      <div className="split">
        <section className="card stack">
          <h3>Items</h3>
          {o.items.map((i) => (
            <div className="between" key={i.dish_id}>
              {i.quantity} × {i.name}
              <b>₹{i.quantity * i.price}</b>
            </div>
          ))}
          <hr />
          <b>Total · ₹{o.total}</b>
          <small>Order {id}</small>
        </section>
        <div className="stack">
          <section className="card">
            <h3>Address</h3>
            <p>{o.address}</p>
          </section>
          <Receipt data={o.safety_receipt} />
        </div>
      </div>
      {["PLACED", "ACCEPTED"].includes(o.status) ? (
        <Button
          variant="outline"
          onClick={async () => {
            if (confirm("Cancel this order?"))
              try {
                await api("cancel_order", { order_id: id });
                say("Cancelled.");
              } catch (e) {
                say(message(e));
              }
          }}
        >
          Cancel order
        </Button>
      ) : (
        <Button
          onClick={async () => {
            if (confirm("Replace your basket with this order?"))
              try {
                await post("commerce/reorder", { order_id: id });
                router.push("/checkout");
              } catch (e) {
                say(message(e));
              }
          }}
        >
          Reorder
        </Button>
      )}
      <p role="status">{notice || error}</p>
    </div>
  );
}
