import { expect, test } from "vitest";
import {
  preferences,
  credentials,
  destination,
  profileInput,
} from "../lib/domain/inputs";
const sample = {
  city: "Bengaluru",
  diet: "veg",
  allergens: ["Peanuts", "peanut", "tree nuts"],
  budget: 500,
};
test("normalises known allergens and rejects unknown allergens", () => {
  expect(preferences.parse(sample).allergens).toEqual(["peanut", "tree_nut"]);
  expect(
    preferences.safeParse({ ...sample, allergens: ["mystery"] }).success,
  ).toBe(false);
});
test("rejects identity injection and invalid profiles", () => {
  for (const invalid of [
    { userId: "123" },
    { budget: 0 },
    { city: "London" },
    { diet: "any" },
  ])
    expect(preferences.safeParse({ ...sample, ...invalid }).success).toBe(
      false,
    );
  expect(
    profileInput.safeParse({ ...sample, address: "Test", lat: 91, lng: 70 })
      .success,
  ).toBe(false);
});
test("redirects stay local and password bytes cannot truncate", () => {
  expect(destination("//example.org")).toBe("/profile");
  expect(destination("/connect")).toBe("/connect");
  expect(
    credentials.safeParse({
      email: "test@example.org",
      password: "🍎".repeat(20),
    }).success,
  ).toBe(false);
});
