import Link from "next/link";
import { MapPin, Search, ArrowUpRight, Sparkles } from "lucide-react";
import { requireAccount } from "../account";
import { recommendations } from "../../lib/domain/personal";
import { ClearHistory, HeartButton } from "../personal";
export const metadata = { title: "For you" };
export default async function Home() {
  const { uid, profile } = await requireAccount("/home");
  const p = profile!;
  const { menus, prefs, picks } = await recommendations(uid, p);
  const seen = new Set<string>();
  const top = picks
    .filter((x) => !seen.has(x.rid) && seen.add(x.rid))
    .slice(0, 6);
  const links = menus.flatMap(({ r, items }) => [
    { id: r.id, name: r.name, detail: r.cuisine, href: "/restaurants/" + r.id },
    ...items.map((d) => ({
      id: d.id,
      name: d.name,
      detail: r.name,
      href: "/restaurants/" + r.id + "#" + d.id,
    })),
  ]);
  const find = (ids: string[]) =>
    ids.flatMap((id) => links.find((x) => x.id === id) ?? []);
  const fav = find(prefs.favourites),
    recent = find(prefs.recent);
  const hour = new Date(Date.now() + 19800000).getUTCHours();
  return (
    <div className="stack forYou">
      <section className="welcomePanel stack">
        <Link href="/profile" className="row textLink">
          <MapPin size={18} /> {p.city} · {p.address}
        </Link>
        <h1>
          {hour < 11
            ? "Good morning"
            : hour < 17
              ? "Good afternoon"
              : "Good evening"}
          .<br />
          What sounds good?
        </h1>
        <form action="/restaurants" className="row">
          <input
            aria-label="Search restaurants and dishes"
            name="q"
            type="search"
            maxLength={120}
            placeholder="Search dishes, cuisines or restaurants"
          />
          <button className="btn primary" type="submit">
            <Search size={18} />
            Search
          </button>
        </form>
        <div className="choices">
          <Link href="/genie" className="chip">
            <Sparkles size={16} /> Ask Genie
          </Link>
          <Link
            className="chip"
            href={"/restaurants?open=yes&price=" + p.budget}
          >
            Within ₹{p.budget}
          </Link>
          <Link className="chip" href="/restaurants?sort=eta&open=yes">
            Fastest delivery
          </Link>
          <Link className="chip" href="/orders">
            Order again
          </Link>
        </div>
      </section>
      <section className="stack">
        <div className="between">
          <h2>Picked for you</h2>
          <Link className="textLink" href="/restaurants">
            All restaurants →
          </Link>
        </div>
        <p className="small">
          Open now and within ₹{p.budget}. We use your diet, allergens,
          favourites, browsing and past orders.
        </p>
        {!top.length && (
          <p>
            No open kitchens match your preferences and budget right now. Check
            opening hours in Restaurants.
          </p>
        )}
        <div className="kitchens">
          {top.map((x) => (
            <article key={x.id} className="card stack pick">
              <div
                className={
                  "between cuisine tone" + (x.cuisine.charCodeAt(0) % 4)
                }
              >
                <b>{x.cuisine}</b>
                <HeartButton
                  name={x.name}
                  id={x.id}
                  saved={prefs.favourites.includes(x.id)}
                />
              </div>
              <Link
                href={"/restaurants/" + x.rid + "#" + x.id}
                className="stack"
              >
                <small className="row">
                  <span className={"vegMark " + x.veg} />
                  {x.veg} · {x.reason}
                </small>
                <h3>{x.name}</h3>
                <p>{x.restaurant}</p>
                <div className="between">
                  <b>
                    ₹{x.price} · {x.eta} min
                  </b>
                  <ArrowUpRight size={18} />
                </div>
              </Link>
            </article>
          ))}
        </div>
      </section>
      {[
        { title: "Favourites", list: fav },
        { title: "Recently viewed", list: recent },
      ].map(({ title, list }) => (
        <section key={title} className="stack">
          <div className="between">
            <h2>{title}</h2>
            {list === recent && !!recent.length && <ClearHistory />}
          </div>
          {!list.length ? (
            <p>
              {list === fav
                ? "Tap a heart on a menu to save a restaurant or dish here."
                : "Kitchens you visit in " + p.city + " will appear here."}
            </p>
          ) : (
            <div className="kitchens">
              {list.map((x) => (
                <div className="card between" key={x.id}>
                  <Link href={x.href}>
                    <b>{x.name}</b>
                    <p className="small">{x.detail}</p>
                  </Link>
                  <HeartButton
                    id={x.id}
                    name={x.name}
                    saved={prefs.favourites.includes(x.id)}
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
