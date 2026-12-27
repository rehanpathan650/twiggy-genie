import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import assert from "node:assert/strict";
import { results, tools, type Tool, type Result } from "../lib/domain/rules";

async function main() {
  const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3102";
  const endpoint = new URL("/mcp", base);
  assert.equal((await fetch(endpoint, { method: "POST" })).status, 401);
  const response = await fetch(base + "/api/eval/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      city: "Bengaluru",
      allergens: ["peanut"],
      diet: "veg",
      budget: 500,
    }),
  });
  assert(response.ok);
  const { token } = await response.json();
  const client = new Client({ name: "twiggy-smoke", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(endpoint, {
      requestInit: { headers: { Authorization: "Bearer " + token } },
    }),
  );
  try {
    const names = (await client.listTools()).tools.map((t) => t.name);
    assert.deepEqual(names.sort(), Object.keys(tools).sort());
    async function call<T extends Tool>(
      name: T,
      args: Record<string, unknown> = {},
    ): Promise<Result<T>> {
      const r = await client.callTool({ name, arguments: args });
      assert(!r.isError, "Failure in " + name);
      console.log("OK", name);
      return results[name].parse(r.structuredContent) as Result<T>;
    }
    const result = await call("search_restaurants", { max_price: 500 });
    const r = result.restaurants[0];
    assert(r, "No available open restaurants");
    const menu = await call("get_menu", { restaurant_id: r.id });
    const dish = menu.dishes.find((d) => d.id === r.best_dish);
    assert(
      dish &&
        !dish.blocked_reason &&
        !dish.allergens.includes("peanut") &&
        dish.veg_type === "veg",
    );
    await call("add_to_cart", { dish_id: dish.id, quantity: 1 });
    assert.equal((await call("view_cart")).total, dish.price);
    const preview = await call("preview_order");
    assert(preview.total <= 500 && !preview.extra_confirmation);
    const order = await call("place_order", {
      confirmation_id: preview.confirmation_id,
    });
    assert.deepEqual(preview.safety_receipt, order.safety_receipt);
    assert.equal(
      (await call("track_order", { order_id: order.order_id })).order_id,
      order.order_id,
    );
    assert.equal(
      (await call("cancel_order", { order_id: order.order_id })).status,
      "CANCELLED",
    );
  } finally {
    await client.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
