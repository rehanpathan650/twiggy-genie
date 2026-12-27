import { requireAccount } from "../../account";
import { OrderDetail } from "../../shop";
export const metadata = { title: "Track order" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireAccount("/orders/" + id);
  return <OrderDetail id={id} />;
}
