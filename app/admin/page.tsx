import { notFound } from "next/navigation";
import { requireAccount } from "../account";
import { dashboard, identity } from "../../lib/domain/personal";
import Revoke from "./revoke";
export const metadata = { title: "Super admin", robots: { index: false } };
export default async function Admin() {
  const { uid } = await requireAccount("/admin");
  if (!(await identity(uid)).admin) notFound();
  const { counts, log } = await dashboard(uid);
  return (
    <div className="stack">
      <h1>Super admin</h1>
      <p>
        Platform totals include simulated activity. Customer counts exclude
        evaluation users.
      </p>
      <div className="kitchens">
        {Object.entries(counts).map(([name, value]) => (
          <div className="card" key={name}>
            <small>
              {
                {
                  tokens: "Active assistant tokens",
                  orders: "Simulated orders",
                  customers: "Customer accounts",
                  restaurants: "Restaurants",
                  cancelled: "Cancelled orders",
                }[name]
              }
            </small>
            <h2>{Number(value).toLocaleString("en-IN")}</h2>
          </div>
        ))}
      </div>
      <Revoke />
      <section className="card stack">
        <h2>Recent admin activity</h2>
        {log.map((row) => (
          <div key={row.id} className="break-all">
            <small>{row.createdAt.toISOString()}</small>
            <p>{row.action}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
