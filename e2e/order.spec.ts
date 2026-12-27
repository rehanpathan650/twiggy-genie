import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
const baseURL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3102";
test.use({ baseURL });
test("authenticated Genie, checkout, group, history, tracking and responsive screens", async ({
  page,
}) => {
  test.setTimeout(600000);
  page.setDefaultTimeout(90000);
  page.setDefaultNavigationTimeout(150000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
  const api = async (path: string, data: unknown) => {
    const r = await page.request.post("/api/" + path, {
      headers: { Origin: baseURL },
      data,
    });
    expect(r.ok(), path + " " + r.status()).toBeTruthy();
    return r.json();
  };
  await api("signup", {
    email: randomUUID() + "@example.test",
    password: randomUUID(),
  });
  await api("profile", {
    city: "Bengaluru",
    diet: "veg",
    allergens: ["peanut"],
    lat: 12.97,
    lng: 77.59,
    budget: 900,
    address: "Test address",
  });
  await page.goto("/genie", { waitUntil: "domcontentloaded" });
  const send = async (text: string) => {
    await page.getByLabel("Ask Genie").fill(text);
    await page.getByRole("button", { name: "Send", exact: true }).click();
  };
  await send("a veg dish under ₹2");
  await page
    .getByRole("button", { name: /₹.*dishes/ })
    .first()
    .click({ timeout: 60000 });
  await expect(page.getByText("Yes, confirm")).toBeVisible({ timeout: 60000 });
  await page.screenshot({ path: "test-results/genie.png" });
  await api("commerce/clear", {});
  await page.goto("/restaurants", {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  await page.locator(".kitchen").first().click();
  await page.waitForURL(/restaurants\/R[0-9]+/);
  const menuPath = new URL(page.url()).pathname;
  await page.locator('button[aria-label^="Add "]:enabled').first().click();
  await page.getByText("Review order", { exact: true }).first().click();
  await expect(page.getByText("Safety Receipt")).toBeVisible({
    timeout: 50000,
  });
  const link = await api("commerce/share", {});
  const guest = { name: "Guest", diet: "veg", allergens: ["peanut"] };
  const menu = await api("commerce/join", { key: link.key, person: guest });
  await api("commerce/join", {
    key: link.key,
    person: guest,
    dish_id: menu.dishes[0].id,
  });
  await page.reload();
  await page.getByText("Safety Receipt").click();
  await page.getByRole("button", { name: /Confirm order|Approve ₹/ }).click();
  await page.waitForURL(/orders\//, { timeout: 50000 });
  const order = new URL(page.url()).pathname;
  await expect(page.getByText("Safety Receipt")).toBeVisible({
    timeout: 40000,
  });
  const issues = [];
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 860 });
    for (const route of [
      "/",
      "/login",
      "/access",
      "/access?purpose=reset",
      "/signup",
      "/onboarding",
      "/restaurants",
      menuPath,
      "/genie",
      "/checkout",
      "/orders",
      order,
      "/profile",
      "/connect",
      "/group",
      "/missing",
    ]) {
      const r = await page.goto(route, {
        timeout: 90000,
        waitUntil: "domcontentloaded",
      });
      if (route === "/") await page.waitForURL("**/home");
      if (route !== "/missing" && r?.status() !== 200)
        issues.push([route, r?.status()]);
      await page.locator("main").waitFor();
      await page.waitForTimeout(350);
      const actual = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      if (actual > width) issues.push([route, width, actual]);
      if (
        width === 360 &&
        ["/", "/restaurants", "/genie", "/profile"].includes(route)
      )
        await page.screenshot({
          path: "test-results/mobile" + route.replace("/", "") + ".png",
        });
    }
  }
  expect(issues).toEqual([]);
  expect(errors).toEqual([]);
});
