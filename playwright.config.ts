import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 60000,
  expect: { timeout: 12000 },
  use: {
    actionTimeout: 12000,
    channel: process.env.PW_CHANNEL || "msedge",
    headless: true,
  },
});
