"use client";
import { Sheet } from "../sheet";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowUp,
  Mic,
  Plus,
  Square,
  Volume2,
  VolumeX,
  History,
} from "lucide-react";
import { Button, Mark } from "../ui";
import { Cart, Receipt, useCart, useTracking } from "../shop";
import type { Turn } from "../../lib/domain/genie";
type Thread = { id: string; title: string };
function Trace({ turn }: { turn: Turn }) {
  return (
    <Sheet
      title="Tool activity"
      label={"View " + turn.trace.length + " tool calls"}
    >
      {turn.trace.map((t, i) => (
        <div key={t.tool + t.duration + String(i)} className="border-t py-4">
          <b>{t.tool}</b>
          <p>
            {t.summary} · {t.duration} ms
          </p>
          <pre className="small whitespace-pre-wrap break-all">
            {JSON.stringify(t.args, null, 2)}
          </pre>
        </div>
      ))}
    </Sheet>
  );
}
function TurnCard({
  turn,
  act,
}: {
  turn: Turn;
  act?: (text: string, choice?: number) => void;
}) {
  const a = turn.preview,
    o = turn.order,
    d = turn.dish;
  const { order } = useTracking(act ? o?.order_id : undefined);
  return (
    <motion.article
      transition={{ duration: 0.2, ease: "easeOut" }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="stack"
    >
      <div className="bubble">{turn.text}</div>
      <div className="row">
        <Mark />
        <b>Genie</b>
      </div>
      <div>{turn.reply}</div>
      {d && (
        <div className="card tint">
          <small>
            {
              turn.matches?.restaurants.find((r) => r.id === d.restaurant_id)
                ?.name
            }
          </small>
          <div className="between">
            <strong>{d.name}</strong>
            <b>₹{d.price}</b>
          </div>
          <p>
            {d.veg_type} · {d.eta_minutes} min · Spice {d.spice_level}/5
          </p>
        </div>
      )}
      {turn.kind === "results" &&
        turn.matches?.restaurants.slice(0, 3).map((r) => (
          <Link className="textLink" key={r.id} href={"/restaurants/" + r.id}>
            {r.name} · From ₹{r.min_price} →
          </Link>
        ))}
      {a && (
        <div className="card stack">
          <h3>{a.restaurant}</h3>
          {a.items.map((i) => (
            <div key={i.dish_id} className="between">
              {i.quantity} × {i.name}
              <b>₹{i.quantity * i.price}</b>
            </div>
          ))}
          <hr />
          <b>
            ₹{a.total} · {a.eta_minutes} min
          </b>
          <p>{a.address}</p>
          <Receipt data={a.safety_receipt} />
          {act && (
            <div className="row">
              <Button onClick={() => act("Yes")}>
                {turn.kind === "second" ? "Confirm again" : "Yes, confirm"}
              </Button>
              <Button variant="ghost" onClick={() => act("No")}>
                No
              </Button>
            </div>
          )}
        </div>
      )}
      {act &&
        turn.matches?.relaxations.map((x, i) => (
          <button
            type="button"
            key={x.field}
            className="chip"
            onClick={() => act(x.label, i)}
          >
            {x.label} · {x.count} dishes
          </button>
        ))}
      {o && (
        <Link
          aria-live="polite"
          className="btn outlineBtn"
          href={"/orders/" + o.order_id}
        >
          {(order ?? o).status.replaceAll("_", " ")} · Track order →
        </Link>
      )}
      {turn.trace.length > 0 && (
        <div>
          <Trace turn={turn} />
        </div>
      )}
    </motion.article>
  );
}
type Speech = {
  lang: string;
  start: () => void;
  onresult: (event: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
};
export default function Chat({
  initial,
  city,
}: {
  initial: Thread[];
  city: string;
}) {
  const [list, setList] = useState(initial),
    [id, select] = useState<string>(),
    [turns, set] = useState<Turn[]>([]),
    [input, type] = useState(""),
    [pending, start] = useState(""),
    [partial, paint] = useState(""),
    [error, fail] = useState(""),
    [sound, audio] = useState(false),
    [hint, suggest] = useState("Something spicy under ₹300");
  const controller = useRef<AbortController | null>(null),
    bottom = useRef<HTMLDivElement>(null);
  const basket = useCart();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    fetch("/api/suggestion")
      .then((r) => r.json())
      .then((x) => {
        if (x.prompt) suggest(x.prompt);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (pending || turns.length || partial)
      bottom.current?.scrollIntoView({ block: "nearest" });
  }, [turns, pending, partial]);
  async function open(next?: string) {
    if (pending) return;
    fail("");
    select(next);
    set([]);
    if (next)
      try {
        const r = await fetch("/api/chat?id=" + next);
        if (!r.ok) throw Error();
        set(await r.json());
      } catch {
        fail("Could not open this conversation.");
      }
  }
  async function send(text: string, choice?: number) {
    if (!text.trim() || pending) return;
    const c = new AbortController();
    controller.current = c;
    fail("");
    type("");
    start(text);
    paint("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: c.signal,
        body: JSON.stringify({ text, id, choice }),
      });
      if (!res.ok || !res.body) throw Error((await res.json()).error);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const parts = (buf + value).split("\n");
        buf = parts.pop()!;
        for (const line of parts) {
          const x = JSON.parse(line);
          if (x.id) {
            select(x.id);
            setList((prev) => [
              {
                id: x.id,
                title:
                  prev.find((t) => t.id === x.id)?.title ?? text.slice(0, 60),
              },
              ...prev.filter((t) => t.id !== x.id),
            ]);
          }
          if (x.word) paint((t) => t + x.word);
          if (x.turn) {
            set((prev) => [...prev, x.turn]);
            if (sound && window.speechSynthesis)
              speechSynthesis.speak(new SpeechSynthesisUtterance(x.turn.reply));
          }
        }
      }
    } catch (e) {
      fail(
        c.signal.aborted
          ? "Reply stopped. Actions already sent may have completed. Check your basket and orders."
          : e instanceof Error
            ? e.message
            : "Could not send your message.",
      );
      if (!/yes|confirm|haan/i.test(text)) type(text);
    } finally {
      start("");
      paint("");
      basket.refresh();
    }
  }
  function listen() {
    const w = window as Window & {
      SpeechRecognition?: new () => Speech;
      webkitSpeechRecognition?: new () => Speech;
    };
    const MicInput = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!MicInput) {
      fail(
        "Speech input is unavailable in this browser. Type your request below.",
      );
      return;
    }
    const mic = new MicInput();
    mic.lang = "en-IN";
    mic.onresult = (e) => type(e.results[0][0].transcript);
    mic.onerror = () =>
      fail("Microphone unavailable. Type your request instead.");
    mic.start();
  }
  const history = (
    <div className="stack">
      <Button variant="outline" onClick={() => open()}>
        <Plus size={16} />
        New chat
      </Button>
      <b className="small">Recent chats</b>
      {!list.length && <small>Conversations will appear here.</small>}
      {list.map((x) => (
        <button
          type="button"
          key={x.id}
          className={"thread " + (x.id === id ? "tint" : "")}
          onClick={() => open(x.id)}
        >
          {x.title}
        </button>
      ))}
    </div>
  );
  return (
    <div className="chatLayout">
      <aside className="history">{history}</aside>
      <section className="chat">
        <div className="between">
          <div className="historyTrigger">
            <Sheet title="Conversations" label="History">
              {history}
            </Sheet>
          </div>
          <small>{city}</small>
          <button
            type="button"
            className="icon"
            aria-label="Read replies aloud"
            aria-pressed={sound}
            onClick={() => {
              window.speechSynthesis?.cancel();
              audio(!sound);
            }}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
        </div>
        <div className="flow stack" aria-live="polite">
          {!turns.length && !pending && (
            <div className="welcome stack">
              <Mark />
              <h1>What are you craving?</h1>
              <p>
                Tell me your budget, timing and what to avoid. I’ll show you the
                basket before you confirm.
              </p>
              <div className="choices">
                {[
                  hint,
                  "Something spicy under ₹300",
                  "Find a masala dosa",
                  "My usual",
                ]
                  .filter((s, i, a) => a.indexOf(s) === i)
                  .map((s) => (
                    <button
                      type="button"
                      className="chip"
                      key={s}
                      onClick={() => send(s)}
                    >
                      {s}
                    </button>
                  ))}
              </div>
            </div>
          )}
          {turns.map((t, i) => (
            <TurnCard
              key={t.text + String(i)}
              turn={t}
              act={!pending && i === turns.length - 1 ? send : undefined}
            />
          ))}
          {pending && (
            <>
              <div className="bubble">{pending}</div>
              <p>{partial || "Checking your request…"}</p>
            </>
          )}
          {error && (
            <div role="alert">
              {error}
              {input && (
                <Button variant="outline" onClick={() => send(input)}>
                  Retry
                </Button>
              )}
            </div>
          )}
          <div ref={bottom} />
        </div>
        <form
          className="composer row"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <button
            type="button"
            aria-label="Dictate request"
            className="icon"
            onClick={listen}
          >
            <Mic />
          </button>
          <input
            disabled={!ready}
            aria-label="Ask Genie"
            placeholder="Ask Genie…"
            value={input}
            onChange={(e) => type(e.target.value)}
            maxLength={500}
          />
          {pending ? (
            <button
              type="button"
              aria-label="Stop"
              className="icon"
              onClick={() => controller.current?.abort()}
            >
              <Square />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!ready || !input.trim()}
              className="icon primary"
              aria-label="Send"
            >
              <ArrowUp />
            </button>
          )}
        </form>
        <small className="text-center">
          Simulated ordering · Check the Safety Receipt
        </small>
      </section>
      <Cart basket={basket} />
    </div>
  );
}
