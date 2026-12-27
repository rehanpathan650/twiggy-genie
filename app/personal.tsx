"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Heart, Trash2 } from "lucide-react";
import { post, message } from "./request";
import { Button } from "./ui";
import type { settings } from "../lib/domain/personal";
type Places = Awaited<ReturnType<typeof settings>>["addresses"];
export function Visit({ id }: { id: string }) {
  useEffect(() => {
    void post("personal", { op: "visit", id }).catch(() => {});
  }, [id]);
  return null;
}
export function HeartButton({
  id,
  name,
  saved,
}: {
  id: string;
  name: string;
  saved: boolean;
}) {
  const [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [active, set] = useState(saved);
  const router = useRouter();
  useEffect(() => set(saved), [saved]);
  return (
    <span>
      <button
        type="button"
        aria-label={"Favourite " + name}
        aria-pressed={active}
        className="icon saveHeart"
        disabled={busy}
        onClick={async () => {
          wait(true);
          fail("");
          try {
            await post("personal", { op: "heart", id, saved: !active });
            set(!active);
            router.refresh();
          } catch (e) {
            fail(message(e));
          } finally {
            wait(false);
          }
        }}
      >
        <Heart size={19} fill={active ? "currentColor" : "none"} />
      </button>
      {error && <small role="alert">{error}</small>}
    </span>
  );
}
export function ClearHistory() {
  const router = useRouter(),
    [error, fail] = useState("");
  return (
    <>
      <button
        type="button"
        className="textLink min-h-11"
        onClick={async () => {
          try {
            await post("personal", { op: "clear" });
            router.refresh();
          } catch (e) {
            fail(message(e));
          }
        }}
      >
        Clear history
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function Places({
  places,
  checkout = false,
}: {
  places: Places;
  checkout?: boolean;
}) {
  const [label, set] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function change(op: string, label: string) {
    wait(true);
    fail("");
    try {
      await post("personal", { op, label });
      location.reload();
    } catch (e) {
      fail(message(e));
      wait(false);
    }
  }
  if (checkout && !places.length) return null;
  return (
    <section className="stack">
      <h3>{checkout ? "Change delivery address" : "Saved addresses"}</h3>
      {places.map((p) => (
        <div className="between" key={p.label}>
          <div>
            <b>{p.label}</b>
            <p className="small">
              {p.address} · {p.city}
            </p>
          </div>
          <div className="row">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => change("use", p.label)}
            >
              Use
            </Button>
            {!checkout && (
              <button
                type="button"
                className="icon"
                aria-label={"Remove " + p.label}
                disabled={busy}
                onClick={() => change("remove", p.label)}
              >
                <Trash2 size={18} />
              </button>
            )}
          </div>
        </div>
      ))}
      {checkout ? (
        <small>
          Switching updates your default and requests a new preview. A different
          city may require a new basket.
        </small>
      ) : (
        <>
          <small>
            Save your current delivery address with a label. To add another,
            update your profile first.
          </small>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              void change("save", label);
            }}
          >
            <input
              aria-label="Address label"
              placeholder="Home or work"
              required
              maxLength={32}
              value={label}
              onChange={(e) => set(e.target.value)}
            />
            <Button disabled={busy} variant="outline">
              Save address
            </Button>
          </form>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
