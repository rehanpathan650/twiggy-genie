import { test, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import {
  authenticate,
  sessionUser,
  issue,
  tokenUser,
  getProfile,
  saveProfile,
} from "../lib/domain/accounts";
import { requestEmail, finishEmail } from "../lib/domain/email";
import {
  settings,
  identity,
  update,
  adminRevoke,
  dashboard,
  recommendations,
} from "../lib/domain/personal";
const local = test.skipIf(process.env.TEST_DATABASE !== "local");
local(
  "one-time verification, login, reset, revocation and super admin isolation",
  async () => {
    const email = randomUUID() + "@example.test",
      password = randomUUID();
    const original = await authenticate("signup", email, password);
    const uid = (await sessionUser(original))!;
    const guest = await authenticate(
      "signup",
      randomUUID() + "@example.test",
      randomUUID(),
    );
    const other = (await sessionUser(guest))!;
    const token = await issue(uid, "test");
    let letter = "";
    const send = async (_: string, __: string, body: string) => {
      letter = body;
    };
    const code = () => letter.match(/code is (\d{6})/)![1];
    vi.stubEnv("SUPER_ADMIN_USER_ID", uid);
    try {
      expect((await identity(uid)).admin).toBe(false);
      await expect(dashboard(other)).rejects.toThrow("Access denied");
      await expect(adminRevoke(other, uid)).rejects.toThrow("Access denied");
      await requestEmail({ email, purpose: "verify" }, uid, send);
      await expect(
        finishEmail({ email, purpose: "verify", proof: code() }, other),
      ).rejects.toThrow();
      await finishEmail({ email, purpose: "verify", proof: code() }, uid);
      expect((await identity(uid)).admin).toBe(true);
      await adminRevoke(uid, other);
      expect(await sessionUser(guest)).toBeNull();
      expect((await dashboard(uid)).log.length).toBeGreaterThan(0);
      await requestEmail({ email, purpose: "login" }, undefined, send);
      const link = new URLSearchParams(letter.split("#")[1].split("\n")[0]).get(
        "proof",
      )!;
      const fresh = await finishEmail({ email, purpose: "login", proof: link });
      expect(await sessionUser(fresh!)).toEqual(uid);
      await expect(
        finishEmail({ email, purpose: "login", proof: code() }),
      ).rejects.toThrow();
      await requestEmail({ email, purpose: "reset" }, undefined, send);
      const replacement = randomUUID();
      await finishEmail({
        email,
        purpose: "reset",
        proof: code(),
        password: replacement,
      });
      expect(await sessionUser(original)).toBeNull();
      expect(await sessionUser(fresh!)).toBeNull();
      expect(await tokenUser(token)).toBeNull();
      await expect(authenticate("login", email, password)).rejects.toThrow();
      expect(
        await sessionUser(await authenticate("login", email, replacement)),
      ).toBe(uid);
    } finally {
      vi.unstubAllEnvs();
    }
  },
  60000,
);
local(
  "customer lists, address switching and safe personal ranking",
  async () => {
    const create = async () =>
      (await sessionUser(
        await authenticate(
          "signup",
          randomUUID() + "@example.test",
          randomUUID(),
        ),
      ))!;
    const uid = await create(),
      other = await create();
    const p = {
      city: "Bengaluru",
      address: "First address",
      lat: 12.97,
      lng: 77.59,
      diet: "veg",
      allergens: ["peanut"],
      budget: 700,
    } as const;
    await saveProfile(uid, { ...p, allergens: ["peanut"] });
    await update(uid, { op: "save", label: "Work" });
    await saveProfile(uid, {
      ...p,
      address: "Second address",
      allergens: ["peanut"],
    });
    await update(uid, { op: "use", label: "Work" });
    expect((await getProfile(uid))!.address).toBe(p.address);
    const profile = (await getProfile(uid))!;
    const { picks, menus } = await recommendations(uid, profile);
    expect(picks.length).toBeGreaterThan(1);
    for (const x of picks) {
      expect(x.veg).toBe("veg");
      expect(x.price).toBeLessThanOrEqual(700);
      expect(
        menus.find((m) => m.r.id === x.rid)!.items.find((d) => d.id === x.id)!
          .allergens,
      ).not.toContain("peanut");
    }
    const chosen = picks[1];
    await update(uid, { op: "heart", id: chosen.id, saved: true });
    await update(uid, { op: "visit", id: chosen.rid });
    expect((await recommendations(uid, profile)).picks[0].id).toBe(chosen.id);
    expect((await settings(other)).favourites).toEqual([]);
    expect((await settings(other)).addresses).toEqual([]);
    expect((await settings(uid)).recent).toEqual([chosen.rid]);
    await update(uid, { op: "clear" });
    expect((await settings(uid)).recent).toEqual([]);
  },
  30000,
);
