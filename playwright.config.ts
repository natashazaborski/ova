import { defineConfig, devices } from "@playwright/test";

/** Browser tests use the dev server, the only place drafts can be read. */
export default defineConfig({
  testDir: "tests/e2e",
  // One at a time: software 3D is heavy, and a busy machine makes timing tests lie.
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  use: { baseURL: "http://localhost:3000",
    // Recording slows a busy laptop enough to fail timing tests. Ask for it with TRACE=1.
    trace: process.env.TRACE ? "retain-on-failure" : "off",
    // Software WebGL, so 3D is really drawn on machines without a GPU.
    launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  webServer: { command: "npm run dev", url: "http://localhost:3000", reuseExistingServer: true },
});
