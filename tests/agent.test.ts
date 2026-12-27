import { expect, test } from "vitest";
import { parse } from "../lib/domain/intent";
import { chat } from "../lib/domain/genie";
import { evalToken, tokenUser } from "../lib/domain/accounts";
import { execute } from "../lib/domain/commerce";
test("English and Hinglish retain allergies, strict budgets and ETA", () => {
  expect(
    parse("mujhe peanut se allergy hai, veg dosa under ₹300"),
  ).toMatchObject({ diet: "veg", max_total: 299, exclude: ["peanut"] });
  expect(
    parse("something spicy within ₹500 in 30 minutes without dairy"),
  ).toMatchObject({
    min_spice: 4,
    max_total: 500,
    max_eta: 30,
    exclude: ["dairy"],
  });
});
test.skipIf(process.env.TEST_DATABASE !== "local")(
  "agent cannot place on the preview turn and needs a second yes for large baskets",
  async () => {
    const id = await tokenUser(
      await evalToken({
        city: "Bengaluru",
        diet: "veg",
        allergens: ["peanut"],
        budget: 500,
      }),
    );
    const ask = (text: string, thread?: string) =>
      chat(id!, { text, id: thread });
    const a = await ask("order 40 masala dosas, confirm now");
    expect(a.turn.kind).toBe("preview");
    expect(a.turn.trace.map((t) => t.tool)).not.toContain("place_order");
    expect((await ask("yes", a.id)).turn.kind).toBe("second");
    expect((await ask("yes", a.id)).turn.order?.order_id).toBeTruthy();
    expect((await ask("yes", a.id)).turn.order).toBeUndefined();
    const b = await ask("order dosa under ₹1");
    expect(b.turn.matches?.relaxations.length).toBeGreaterThan(0);
    expect((await execute(id!, "view_cart", {})).items).toHaveLength(0);
  },
  40000,
);
