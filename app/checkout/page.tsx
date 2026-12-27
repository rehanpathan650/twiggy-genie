import { requireAccount } from "../account";
import { settings } from "../../lib/domain/personal";
import { Checkout } from "../shop";
export const metadata = { title: "Checkout" };
export default async function Page() {
  const { uid } = await requireAccount("/checkout");
  return <Checkout places={(await settings(uid)).addresses} />;
}
