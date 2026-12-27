"use client";
import { useState } from "react";
type City = {
  city: string;
  restaurants: {
    id: string;
    name: string;
    cuisine: string;
    rating: number;
    dishes: number;
  }[];
};
export default function Cities({ cities }: { cities: City[] }) {
  const [selected, select] = useState(cities[0]);
  return (
    <>
      <div className="choices" role="group" aria-label="Select a city">
        {cities.map((c) => (
          <button
            className="chip"
            key={c.city}
            aria-pressed={selected.city === c.city}
            onClick={() => select(c)}
          >
            {c.city}
          </button>
        ))}
      </div>
      <h2 aria-live="polite">
        {selected.restaurants.length} restaurants in {selected.city}
      </h2>
      <ul>
        {selected.restaurants.map((r) => (
          <li className="card" key={r.id}>
            <span aria-label={"Rating " + r.rating}>
              ★ {r.rating.toFixed(1)}
            </span>
            <b>{r.name}</b>
            <div>
              {r.cuisine} · {r.dishes} dishes
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
