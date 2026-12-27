import Access from "./form";
import { destination } from "../../lib/domain/inputs";
import { requireAccount } from "../account";
import { db } from "../../lib/domain/accounts";
import { users } from "../../lib/domain/schema";
import { eq } from "drizzle-orm";
export const metadata = { title: "Email access" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ purpose?: string; next?: string }>;
}) {
  const { purpose, next } = await searchParams;
  let email = "";
  if (purpose === "verify") {
    const { uid } = await requireAccount("/profile");
    const [u] = await db()
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, uid));
    email = u.email ?? "";
  }
  return (
    <Access
      initial={purpose === "verify" || purpose === "reset" ? purpose : "login"}
      initialEmail={email}
      next={destination(next)}
    />
  );
}
