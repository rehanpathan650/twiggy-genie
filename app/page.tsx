import Link from "next/link";
import {
  ArrowRight,
  MessagesSquare,
  ShieldCheck,
  ClipboardCheck,
  PlugZap,
} from "lucide-react";
import { readCatalogue } from "../lib/domain/catalogue";
import Demo from "./demo";
export const metadata = { title: "Food ordering in your own words" };
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionUser } from "../lib/domain/accounts";
export default async function Home() {
  if (await sessionUser((await cookies()).get("twiggy")?.value))
    redirect("/home");
  const { items, kitchens } = readCatalogue();
  const d = items.find((x) => x.id === "D0001")!;
  const r = kitchens.find((x) => x.id === d.restaurant_id)!;
  return (
    <div className="home">
      <section className="hero">
        <div className="lead">
          <div className="eyebrow">
            <span /> Food delivery assistant
          </div>
          <h1>
            Food ordering,
            <br />
            <em>in your own words.</em>
          </h1>
          <p>
            Tell Genie what you’re craving, what to avoid and how much to spend.
            Review every dish before you confirm.
          </p>
          <div className="choices">
            <Link prefetch={false} className="btn primary" href="/genie">
              Try Genie <ArrowRight size={20} />
            </Link>
            <Link
              prefetch={false}
              className="btn outlineBtn"
              href="/restaurants"
            >
              Browse restaurants
            </Link>
          </div>
          <small>
            {kitchens.length} restaurants ·{" "}
            {items.length.toLocaleString("en-IN")} dishes ·{" "}
            {new Set(kitchens.map((x) => x.city)).size} cities
          </small>
        </div>
        <Demo
          dish={d.name}
          price={d.price}
          time={d.prep_minutes}
          kitchen={r.name}
        />
      </section>
      <section className="steps">
        <h2>How it works</h2>
        <div className="kitchens">
          {[
            [
              MessagesSquare,
              "Ask Genie",
              "Start with a dish or describe your budget, diet and delivery time.",
            ],
            [
              ShieldCheck,
              "Review the details",
              "Check the basket, estimated arrival and ingredient notes on your Safety Receipt.",
            ],
            [
              ClipboardCheck,
              "Confirm your order",
              "Approve the exact total, then follow your simulated delivery in real time.",
            ],
          ].map(([Icon, title, text]) => {
            const StepIcon = Icon as typeof ShieldCheck;
            return (
              <article className="stack" key={String(title)}>
                <StepIcon />
                <h3>{String(title)}</h3>
                <p>{String(text)}</p>
              </article>
            );
          })}
        </div>
      </section>
      <section className="card tint between flex-wrap gap-6">
        <div className="stack">
          <h2>Bring Twiggy to your assistant</h2>
          <p>Use a private MCP token to browse, review and order.</p>
        </div>
        <Link prefetch={false} className="btn outlineBtn" href="/connect">
          <PlugZap size={20} />
          Connect your assistant
        </Link>
      </section>
      <footer className="between flex-wrap gap-4">
        <small>Simulated orders only. No charges or real deliveries.</small>
        <small>
          Allergens are restaurant-reported. Cross-contact is possible.
        </small>
      </footer>
    </div>
  );
}
