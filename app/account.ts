import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getProfile, sessionUser } from "../lib/domain/accounts";
import { profileInput } from "../lib/domain/inputs";
export async function requireAccount(path: string) {
  const uid = await sessionUser((await cookies()).get("twiggy")?.value);
  if (!uid) redirect("/login?next=" + encodeURIComponent(path));
  const data = await getProfile(uid);
  if (!data && path !== "/onboarding")
    redirect("/onboarding?next=" + encodeURIComponent(path));
  return { uid, profile: data ? profileInput.strip().parse(data) : null };
}
