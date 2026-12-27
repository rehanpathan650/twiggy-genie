import Link from "next/link";
import { requireAccount } from "../account";
import { history } from "../../lib/domain/commerce";
import { Empty } from "../ui";
export const metadata = { title: "Orders" };
export default async function Page() {
  const { uid } = await requireAccount("/orders"),
    all = await history(uid);
  return (
    <div className="orders stack">
      <h1>Your orders</h1>
      {!all.length ? (
        <Empty
          title="No orders yet"
          detail="Your first order and its updates will appear here."
        />
      ) : (
        ["Active", "Past orders"].map((title, i) => {
          const rows = all.filter(
            (o) => Number(["CANCELLED", "DELIVERED"].includes(o.status)) === i,
          );
          return rows.length ? (
            <section className="stack" key={title}>
              <h2>{title}</h2>
              {rows.map((o) => (
                <Link
                  key={o.order_id}
                  className="card stack"
                  href={"/orders/" + o.order_id}
                >
                  <div className="between">
                    <b className="capitalize">
                      {o.status.toLowerCase().replaceAll("_", " ")}
                    </b>
                    <b>₹{o.total}</b>
                  </div>
                  {o.items.join(", ")}
                  <div className="between">
                    <small>
                      {new Date(o.created_at).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}{" "}
                      IST
                    </small>
                    <span className="textLink">
                      {i ? "Details & reorder" : "Track"} →
                    </span>
                  </div>
                </Link>
              ))}
            </section>
          ) : null;
        })
      )}
    </div>
  );
}
