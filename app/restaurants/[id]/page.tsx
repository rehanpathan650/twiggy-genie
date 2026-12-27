import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { getProfile, sessionUser } from "../../../lib/domain/accounts";
import { results } from "../../../lib/domain/rules";
import { cities } from "../../../lib/domain/inputs";
import { discover } from "../../../lib/domain/discovery";
import { restaurants } from "../../../lib/domain/schema";
import { db } from "../../../lib/domain/accounts";
import { eq } from "drizzle-orm";
import { settings } from "../../../lib/domain/personal";
import Menu from "./menu";
export const metadata = { title: "Restaurant menu" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [r] = await db()
    .select({ city: restaurants.city })
    .from(restaurants)
    .where(eq(restaurants.id, id));
  if (!r) notFound();
  const uid = await sessionUser((await cookies()).get("twiggy")?.value);
  const profile = uid ? await getProfile(uid) : null;
  if (profile && profile.city !== r.city) notFound();
  const [lat, lng] = cities[r.city as keyof typeof cities];
  const menu = results.get_menu.parse(
    await discover(
      profile ?? {
        city: r.city,
        lat,
        lng,
        diet: "nonveg",
        allergens: [],
        budget: 1000,
      },
      {},
      id,
    ),
  );
  return (
    <Menu
      saved={uid ? (await settings(uid)).favourites : []}
      menu={menu}
      signed={!!profile}
    />
  );
}
