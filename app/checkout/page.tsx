import { requireAccount } from "../account";
import { Checkout } from "../shop";
export const metadata = { title: "Checkout" };
export default async function Page() {
  await requireAccount("/checkout");
  return <Checkout />;
}
