import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

const baseURL = process.env.TEST_BASE_URL ?? "http://localhost:3101";
test.use({ baseURL });
const profile = {
  city: "Mumbai",
  budget: 500,
  diet: "jain",
  allergens: ["peanuts"],
};
const account = () => ({
  email: randomUUID() + "@example.test",
  password: randomUUID(),
});

test("eval users, sessions, revocation and cross-user boundaries", async ({
  request,
  playwright,
}) => {
  const origin = { Origin: baseURL };
  const second = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: origin,
  });
  const post = (path: string, data: unknown) =>
    request.post("/api/" + path, { data, headers: origin });
  const read = (token: string) =>
    request.get("/api/profile", {
      headers: { Authorization: "Bearer " + token },
    });
  const first = await (await post("eval/token", profile)).json();
  const other = await (await post("eval/token", profile)).json();
  expect(first.token).toBeTruthy();
  expect(first.token).not.toBe(other.token);
  expect(await (await read(first.token)).json()).toEqual({
    ...profile,
    allergens: ["peanut"],
  });
  expect(
    (await post("eval/token", { ...profile, userId: "bad" })).status(),
  ).toBe(400);
  expect((await read("wrong")).status()).toBe(401);
  const data = account();
  expect((await post("signup", data)).ok()).toBeTruthy();
  const original = (await request.storageState()).cookies.find(
    (c) => c.name === "twiggy",
  )!;
  expect(original.httpOnly).toBe(true);
  expect(
    (
      await post("profile", {
        ...profile,
        address: "Test address",
        lat: 19,
        lng: 72,
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.post("/api/logout", {
        data: {},
        headers: { Origin: "https://example.org" },
      })
    ).status(),
  ).toBe(403);
  const { token } = await (await post("tokens", { name: "test" })).json();
  expect((await read(token)).status()).toBe(200);
  expect((await read(original.value)).status()).toBe(401);
  expect(
    (await second.post("/api/signup", { data: account() })).ok(),
  ).toBeTruthy();
  expect((await second.get("/api/profile")).status()).toBe(404);
  const page = await request.get("/connect");
  const html = await page.text();
  expect(html.includes(token)).toBe(false);
  const id = html
    .replaceAll("\\", "")
    .match(/"id":"([0-9a-f-]{36})","name":"test"/)?.[1];
  expect(id).toBeTruthy();
  expect(
    (await second.post("/api/tokens/revoke", { data: { id } })).status(),
  ).toBe(404);
  expect((await post("tokens/revoke", { id })).ok()).toBeTruthy();
  expect((await read(token)).status()).toBe(401);
  await post("logout", {});
  expect(
    (
      await request.get("/api/profile", {
        headers: { cookie: "twiggy=" + original.value },
      })
    ).status(),
  ).toBe(401);
  const bad = await post("login", { ...data, password: randomUUID() });
  expect(bad.status()).toBe(401);
  expect(await bad.json()).toEqual(
    await (await post("login", account())).json(),
  );
  expect((await post("login", data)).ok()).toBeTruthy();
  await second.dispose();
});

test("sign up, onboard, edit preferences and log out", async ({ page }) => {
  test.setTimeout(90000);
  const data = account();
  await page.goto("/connect");
  await expect(page).toHaveURL(/login/);
  await page.getByText("Create an account", { exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeVisible();
  await page.getByLabel("Email address").fill(data.email);
  await page.getByLabel("Password", { exact: true }).fill(data.password);
  await page.locator("form").getByRole("button", { name: "Sign up" }).click();
  await page.getByLabel("Street address").fill("Test address");
  const next = () => page.getByRole("button", { name: "Continue" }).click();
  await next();
  await page.getByRole("button", { name: "Vegetarian", exact: true }).click();
  await next();
  await page.getByRole("button", { name: /^peanut$/i, exact: true }).click();
  await next();
  await page.getByLabel("Budget per order").fill("500");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page).toHaveURL(/connect$/);
  await expect(
    page.getByRole("heading", { name: "Connect your assistant" }),
  ).toBeVisible();
  await page.getByLabel("Token name").fill("Desktop");
  await page.getByRole("button", { name: "Create token" }).click();
  await expect(page.locator("code")).toHaveText(/^[A-Za-z0-9_-]{43}$/);
  await page.getByRole("button", { name: "Done" }).click();
  await page.reload();
  await expect(page.locator("code")).toHaveCount(0);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByText("Token revoked.")).toBeVisible();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    for (const route of [
      "/",
      "/signup",
      "/login",
      "/onboarding",
      "/restaurants",
      "/connect",
      "/missing-page",
      "/profile",
    ]) {
      await page.goto(route);
      if (route === "/") await page.waitForURL("**/home");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        route + " " + width,
      ).toBeLessThanOrEqual(width);
    }
  }
  await page.getByLabel("Budget per order").fill("650");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Profile saved" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Budget per order")).toHaveValue("650");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/login$/);
});

test("login throttling is scoped to repeated attempts", async ({ request }) => {
  test.skip(
    !/^http:\/\/(localhost|127\.0\.0\.1):/.test(baseURL),
    "Local rate-limit check only",
  );
  const data = account();
  for (let i = 0; i < 9; i++) {
    const result = await request.post("/api/login", {
      headers: { Origin: baseURL },
      data,
    });
    expect(result.status()).toBe(i === 8 ? 429 : 401);
  }
});
