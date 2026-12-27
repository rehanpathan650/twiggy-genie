import { expect, test } from "vitest";
import { allows, blocked, travel, isOpen, stage } from "../lib/domain/rules";
import { readCatalogue } from "../lib/domain/catalogue";
const { items, kitchens } = readCatalogue();
const d = items[0],
  p = {
    diet: "veg" as const,
    allergens: ["peanut"],
    city: "Bengaluru",
    lat: 0,
    lng: 0,
    budget: 500,
  };
test("all four diets reject unknown data and respect egg and Jain labels", () => {
  for (const diet of ["veg", "jain", "eggetarian", "nonveg"]) {
    expect(allows({ ...d, veg_type: "egg" }, diet)).toBe(
      ["nonveg", "eggetarian"].includes(diet),
    );
    expect(allows({ ...d, veg_type: "nonveg" }, diet)).toBe(diet === "nonveg");
    expect(allows({ ...d, jain_friendly: false }, diet)).toBe(diet !== "jain");
    expect(allows({ ...d, jain_friendly: true }, diet)).toBe(true);
  }
});
test("unknown or omitted allergens fail closed", () => {
  expect(blocked({ ...d, allergens: ["unlisted"] }, p)).toBeTruthy();
  expect(blocked({ ...d, allergens: ["peanut"] }, p)).toBeTruthy();
  expect(blocked({ ...d, allergens: null! }, p)).toBeTruthy();
  expect(blocked({ ...d, name: "Peanut Chikki" }, p)).toBeTruthy();
});
test("India overnight schedule, disabled flag and travel", () => {
  const r = { ...kitchens[0], open_hours: "18:00-02:00", is_open: true };
  expect(isOpen(r, Date.parse("2026-12-25T20:00Z"))).toBe(true);
  expect(isOpen(r, Date.parse("2026-12-25T20:30Z"))).toBe(false);
  expect(
    isOpen({ ...r, is_open: false }, Date.parse("2026-12-25T20:00Z")),
  ).toBe(false);
  expect(travel({ lat: 0, lng: 0.01 }, p)).toBe(4);
  expect(
    [0, 30, 60, 90, 120].map((t) => stage(new Date(0), null, t * 1000)),
  ).toEqual([
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
  ]);
});
