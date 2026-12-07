import { defineConfig, devices } from "@playwright/test";

const deployedBaseURL = process.env.PLAYWRIGHT_BASE_URL?.trim();
const criticalJourneys = process.env.HFT_CRITICAL_E2E === "1";
const sessionFixtures = process.env.SESSION_RESILIENCE_E2E === "1";
const appwrite = process.env.APP_COMPOSITION === "appwrite" ||
  (Boolean(deployedBaseURL) && process.env.APP_COMPOSITION !== "local");
if (criticalJourneys && (deployedBaseURL || process.env.APP_COMPOSITION !== "local")) {
  throw new Error("Critical fixture journeys require APP_COMPOSITION=local and no PLAYWRIGHT_BASE_URL.");
}
if (sessionFixtures && (!appwrite || deployedBaseURL)) {
  throw new Error("Appwrite session fixtures require APP_COMPOSITION=appwrite and no PLAYWRIGHT_BASE_URL.");
}
const appwriteSpecs = /(auth-live|r1-anonymous|session-resilience)\.spec\.ts/;
const coreSpecs = /(household-onboarding|household-management|expenses|settlements|cards|personal|ui-redesign|mobile-layout|glass-navigation)\.spec\.ts/;
const crossBrowserSpecs = /(cross-browser-smoke|analytics|notifications|profile-display-name|native-indexeddb|personal|mobile-layout|glass-navigation)\.spec\.ts/;
const appwriteTestMatch = sessionFixtures
  ? /(r1-anonymous|session-resilience)\.spec\.ts/
  : /(r1-anonymous|auth-live)\.spec\.ts/;
const secondaryBrowserSelection = appwrite
  ? { testMatch: appwriteTestMatch }
  : criticalJourneys
    ? { testMatch: coreSpecs, grep: /@critical/ }
    : { testMatch: [coreSpecs, crossBrowserSpecs], grep: new RegExp(`@critical|${crossBrowserSpecs.source}`) };

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  testIgnore: appwrite ? [] : appwriteSpecs,
  expect: { timeout: 15_000 },
  use: {
    baseURL: deployedBaseURL || "http://127.0.0.1:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      ...(appwrite ? { testMatch: appwriteTestMatch } : {}),
      use: { ...devices["Desktop Chrome"], launchOptions: { args: ["--disable-gpu"] } },
    },
    {
      name: "firefox",
      ...secondaryBrowserSelection,
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "webkit",
      ...secondaryBrowserSelection,
      use: { ...devices["Desktop Safari"] },
    },
  ],
  webServer: deployedBaseURL ? undefined : {
    command: sessionFixtures
      ? "npm run start -- --hostname 127.0.0.1"
      : "npm run dev -- --hostname 127.0.0.1",
    env: { APP_COMPOSITION: appwrite ? "appwrite" : "local" },
    url: "http://127.0.0.1:3000",
    reuseExistingServer: !process.env.CI && !criticalJourneys && !sessionFixtures,
    timeout: 120_000,
  },
});
