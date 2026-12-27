import { readCatalogue } from "../lib/domain/catalogue";
import Cities from "./cities";

export default function Home() {
  const { kitchens, items } = readCatalogue();
  const cities = Array.from(new Set(kitchens.map((r) => r.city))).map(
    (city) => ({
      city,
      restaurants: kitchens
        .filter((r) => r.city === city)
        .map((r) => ({
          id: r.id,
          name: r.name,
          cuisine: r.cuisine,
          rating: r.rating,
          dishes: items.filter((d) => d.restaurant_id === r.id).length,
        })),
    }),
  );
  return (
    <div className="catalogue">
      <section className="intro">
        <div>
          <p>INDIA &nbsp; / &nbsp; {cities.length} CITIES</p>
          <h1>
            What’s cooking
            <br />
            in <em>your city?</em>
          </h1>
          <div>
            {kitchens.length} restaurants ·{" "}
            {items.length.toLocaleString("en-IN")} dishes
          </div>
          <a className="btn primary mt-6" href="/signup">
            Create your profile →
          </a>
        </div>
        <svg viewBox="0 0 300 240" aria-hidden="true">
          <circle cx="148" cy="118" r="108" fill="#f5c95c" />
          <path
            d="M65 115Q88 50 120 86T195 59M126 116Q115 56 175 93T232 82M90 119Q115 75 150 102T222 77"
            fill="none"
            stroke="#fff6df"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d="M150 113L262 13M173 115L280 39"
            stroke="#213d31"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M40 109H260Q250 170 181 192H119Q53 171 40 109"
            fill="#de4e26"
          />
          <path
            d="M48 129H252M111 194H190"
            stroke="#213d31"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="M122 145Q150 177 178 145"
            stroke="#fff6df"
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
      </section>
      <Cities cities={cities} />
      <footer>Sample menus · Ordering is not available yet.</footer>
    </div>
  );
}
