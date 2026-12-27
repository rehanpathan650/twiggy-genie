import { cookies } from "next/headers";
import { sessionUser, getProfile } from "../../lib/domain/accounts";
import { discover } from "../../lib/domain/discovery";
import { filters, results } from "../../lib/domain/rules";
import { cities } from "../../lib/domain/inputs";
import Directory from "./directory";
export const metadata = { title: "Restaurants" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const uid = await sessionUser((await cookies()).get("twiggy")?.value);
  const profile = uid ? await getProfile(uid) : null;
  const params = await searchParams;
  const city =
    profile?.city ??
    (Object.hasOwn(cities, params.city) ? params.city : "Bengaluru");
  const [lat, lng] = cities[city as keyof typeof cities];
  const person = profile ?? {
    city,
    lat,
    lng,
    diet: "nonveg" as const,
    allergens: [],
    budget: 1000,
  };
  const parsed = filters.safeParse({
    city,
    query: params.q || undefined,
    cuisine: params.cuisine || undefined,
    veg: params.veg === "yes",
    sort: params.sort || "rating",
    max_price: params.price ? +params.price : undefined,
    max_eta: params.eta ? +params.eta : undefined,
    min_rating: params.rating ? +params.rating : undefined,
    include_closed: params.open !== "yes",
  });
  const f = parsed.success ? parsed.data : { city };
  const result = results.search_restaurants.parse(await discover(person, f));
  return (
    <Directory
      key={JSON.stringify(params)}
      data={result}
      city={city}
      signed={!!profile}
      invalid={!parsed.success}
      params={params}
    />
  );
}
