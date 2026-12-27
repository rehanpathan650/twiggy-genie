import { NextRequest } from "next/server";
import { sessionUser, getProfile } from "../../../lib/domain/accounts";
import { cities } from "../../../lib/domain/inputs";
export async function GET(req: NextRequest) {
  const uid = await sessionUser(req.cookies.get("twiggy")?.value);
  const p = uid ? await getProfile(uid) : null;
  if (!p) return Response.json({}, { status: 401 });
  const [lat, lng] = cities[p.city as keyof typeof cities];
  const hour = new Date(Date.now() + 19800000).getUTCHours();
  let prompt =
    "Suggest " +
    (hour < 11 ? "breakfast" : hour < 16 ? "lunch" : "dinner") +
    " within ₹" +
    p.budget;
  try {
    const res = await fetch(
      "https://api.open-meteo.com/v1/forecast?latitude=" +
        lat +
        "&longitude=" +
        lng +
        "&current=temperature_2m,precipitation",
      { next: { revalidate: 1800 }, signal: AbortSignal.timeout(2000) },
    );
    const { current } = await res.json();
    if (current.precipitation > 0)
      prompt = "Suggest spicy food within ₹" + p.budget;
    if (current.temperature_2m > 32)
      prompt = "Suggest a dessert within ₹" + p.budget;
  } catch {}
  return Response.json({ prompt });
}
