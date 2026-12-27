"use client";
import { Sheet } from "../sheet";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Star, Clock3, ArrowUpRight, MapPin, Search } from "lucide-react";
import { cities } from "../../lib/domain/inputs";
import type { Result } from "../../lib/domain/rules";
import { Button } from "../ui";
export default function Directory({
  data,
  city,
  signed,
  params,
  invalid,
}: {
  data: Result<"search_restaurants">;
  city: string;
  signed: boolean;
  params: Record<string, string>;
  invalid: boolean;
}) {
  const router = useRouter();
  const pages = Math.ceil(data.restaurants.length / 9);
  const page = Math.min(
    pages || 1,
    Math.max(1, Math.floor(Number(params.page)) || 1),
  );
  function href(changes: Record<string, string>) {
    const p = new URLSearchParams({ ...params, ...changes });
    p.forEach((v, k) => {
      if (!v) p.delete(k);
    });
    return "/restaurants?" + p;
  }
  const form = (
    <form className="filters" action="/restaurants">
      <label>
        Search
        <input
          name="q"
          type="search"
          maxLength={120}
          defaultValue={params.q}
          placeholder="Dish or kitchen"
        />
      </label>
      {!signed && (
        <label>
          City
          <select name="city" defaultValue={city}>
            {Object.keys(cities).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      )}
      <label>
        Cuisine
        <select name="cuisine" defaultValue={params.cuisine}>
          <option value="">All</option>
          {[
            "South Indian",
            "North Indian",
            "Chinese",
            "Biryani",
            "Street Food",
            "Healthy",
            "Seafood",
            "Desserts",
          ].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Max ₹
        <input name="price" type="number" min="1" defaultValue={params.price} />
      </label>
      <label>
        Max min
        <input
          name="eta"
          type="number"
          min="1"
          max="1440"
          defaultValue={params.eta}
        />
      </label>
      <label>
        Rating
        <select name="rating" defaultValue={params.rating}>
          <option value="">Any</option>
          {[3, 3.5, 4, 4.5].map((n) => (
            <option value={n} key={n}>
              {n}+
            </option>
          ))}
        </select>
      </label>
      <label>
        Sort by
        <select name="sort" defaultValue={params.sort}>
          <option value="rating">Rating</option>
          <option value="price">Price</option>
          <option value="eta">ETA</option>
        </select>
      </label>
      <label className="row">
        <input
          type="checkbox"
          name="veg"
          value="yes"
          defaultChecked={params.veg === "yes"}
        />
        Veg
      </label>
      <label className="row">
        <input
          type="checkbox"
          name="open"
          value="yes"
          defaultChecked={params.open === "yes"}
        />
        Open
      </label>
      <Button>
        <Search size={16} />
        Apply
      </Button>
    </form>
  );
  return (
    <div className="stack">
      <div className="between">
        <h1>Restaurants in {city}</h1>
        <Link className="textLink" href={signed ? "/profile" : "/signup"}>
          <MapPin size={18} />
          {signed ? "Edit" : "Sign up"}
        </Link>
      </div>
      <p>
        {signed
          ? "Menus use your saved diet and allergens."
          : "Showing menus near the city centre. Sign in for personal filters and delivery estimates."}
      </p>
      {signed && (
        <div className="choices">
          <Link href="/home" className="chip">
            For you & favourites
          </Link>
          <Link
            className="chip"
            href={href({ sort: "eta", open: "yes", page: "1" })}
          >
            Fastest nearby
          </Link>
          <Link className="chip" href={href({ rating: "4", page: "1" })}>
            4 stars & above
          </Link>
        </div>
      )}
      <div className="wide">{form}</div>
      <div className="mobile">
        <Sheet title="Search and filter">{form}</Sheet>
      </div>
      <div className="between">
        <b>{data.restaurants.length} kitchens</b>
        <Link className="textLink" href="/restaurants">
          Reset filters
        </Link>
      </div>
      {invalid && (
        <p role="alert">Invalid filters. Showing your city instead.</p>
      )}
      {!data.restaurants.length && (
        <div className="card empty">
          <h2>No exact matches</h2>
          <p>
            Try changing one filter. Your dietary restrictions stay in place.
          </p>
          {data.relaxations.map((opt) => (
            <button
              type="button"
              className="chip"
              key={opt.field}
              onClick={() =>
                router.push(
                  href({
                    [(
                      {
                        max_price: "price",
                        max_eta: "eta",
                        min_rating: "rating",
                      } as Record<string, string>
                    )[opt.field] ?? opt.field]: String(opt.value),
                    page: "1",
                  }),
                )
              }
            >
              {opt.label} · {opt.count} dishes
            </button>
          ))}
        </div>
      )}
      <div className="kitchens">
        {data.restaurants.slice((page - 1) * 9, page * 9).map((r) => (
          <Link
            key={r.id}
            className="card kitchen"
            href={"/restaurants/" + r.id}
          >
            <div className={"cuisine tone" + (r.cuisine.charCodeAt(0) % 4)}>
              <b>{r.cuisine}</b>
              <ArrowUpRight />
            </div>
            <div className="stack p-5">
              <div className="between">
                <h3>{r.name}</h3>
                <span className="row gap-1">
                  <Star size={16} fill="var(--amber)" />
                  {r.rating.toFixed(1)}
                </span>
              </div>
              <div className="between small">
                <span className="row">
                  <Clock3 size={16} />
                  {r.is_open ? r.eta_minutes + " min" : "Closed"}
                </span>
                From ₹{r.min_price}
              </div>
              <small>
                {r.is_open ? "Open · " + r.open_hours + " IST" : r.next_open}
              </small>
            </div>
          </Link>
        ))}
      </div>
      {pages > 1 && (
        <div className="choices justify-center">
          {Array.from({ length: pages }, (_, i) => (
            <Link
              key={String(i + 1)}
              aria-current={i + 1 === page ? "page" : undefined}
              className={"btn " + (i + 1 === page ? "tint" : "outlineBtn")}
              href={href({ page: String(i + 1) })}
            >
              {i + 1}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
