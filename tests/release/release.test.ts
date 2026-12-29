import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import jsQR from "jsqr";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { writeRelease } from "../unit/approved";

/**
 * `npm run test:release`. Builds the real site with made-up approved guides,
 * runs a visit against it, and then withdraws a guide. It refuses to run if
 * real approved files exist, and removes everything it made.
 */
const FOLDER = path.join("content", "reviewed");
const FILES = ["library.json", "take-home.json"].map((f) => path.join(FOLDER, f));
const DIST = ".next-release", PORT = 3218, LOCAL = `http://localhost:${PORT}`, PUBLIC = "https://ova-release.example";
const NEXT = path.join("node_modules", "next", "dist", "bin", "next");
const env = { ...process.env, NODE_ENV: "production", OVA_TEST_DIST: DIST, OVA_PUBLIC_ORIGIN: PUBLIC, OVA_VOICE_MODE: "groq", OVA_ASK_MODE: "groq", GROQ_API_KEY: "" } as NodeJS.ProcessEnv;
const kept = new Map<string, string>();
let server: ChildProcess, browser: Browser, context: BrowserContext, page: Page, mine = false;

beforeAll(async () => {
  if (FILES.some((f) => existsSync(f))) throw new Error("Real approved files are here. This test will not touch them.");
  mine = true;
  // Building writes to these two, so they are put back afterwards.
  for (const f of ["tsconfig.json", "next-env.d.ts"]) if (existsSync(f)) kept.set(f, readFileSync(f, "utf8"));
  writeRelease(FOLDER);
  execFileSync(process.execPath, [NEXT, "build"], { env, stdio: "pipe" });
  server = spawn(process.execPath, [NEXT, "start", "-p", String(PORT)], { env, stdio: "ignore" });
  for (let i = 0; !(await fetch(LOCAL).then((r) => r.ok, () => false)); i++) {
    if (i > 60) throw new Error("The site did not start.");
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch();
  context = await browser.newContext({ viewport: { width: 1180, height: 820 }, permissions: ["clipboard-read", "clipboard-write"] });
  // Stands in for the public address, inside this browser only.
  await context.route(`${PUBLIC}/**`, async (route) => {
    const request = route.request();
    const headers = { ...request.headers() };
    for (const h of ["origin", "referer", "host", "sec-fetch-site"]) delete headers[h];
    const response = await fetch(request.url().replace(PUBLIC, LOCAL), { method: request.method(), headers, body: request.postData() ?? undefined });
    await route.fulfill({ status: response.status, headers: Object.fromEntries([...response.headers].filter(([k]) => !/encoding|length/.test(k))), body: Buffer.from(await response.arrayBuffer()) });
  });
  page = await context.newPage();
  await page.addInitScript(() => (window.print = () => void ((window.top as unknown as { printed: string }).printed = location.pathname)));
}, 300_000);
afterAll(async () => {
  await browser?.close();
  server?.kill();
  if (!mine) return;
  FILES.forEach((f) => rmSync(f, { force: true }));
  for (const [f, text] of kept) writeFileSync(f, text);
  await new Promise((r) => setTimeout(r, 500));
  rmSync(DIST, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
});

const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
const status = async (slug: string) => {
  await page.goto(`${PUBLIC}/take-home/${slug}`);
  await page.locator("[data-handout]").waitFor();
  return page.locator("[data-handout]").getAttribute("data-handout");
};

test("an approved pair can be shown, scanned, copied and printed", async () => {
  await page.goto(`${PUBLIC}/clinical`);
  await click("Title patch and Title ring");
  // Unapproved animations and models stay out, and the drawings still work.
  expect(await page.getByRole("button", { name: /Animation|3D model/ }).count()).toBe(0);
  await page.locator(".stage").waitFor();
  expect(await page.getByText(/draft/i).count()).toBe(0);
  await click("Take-home guide");
  await page.locator('[data-handoff="ready"]').waitFor();
  expect(await page.locator(".clinic-paper [data-handout]").getAttribute("data-handout")).toBe("approved");
  await click("Show QR code");
  const png = (await page.locator("[data-qr]").screenshot()).toString("base64");
  const image = await page.evaluate(async (data) => {
    const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
    const canvas = new OffscreenCanvas(picture.width, picture.height), pen = canvas.getContext("2d")!;
    pen.drawImage(picture, 0, 0);
    return { width: picture.width, height: picture.height, data: [...pen.getImageData(0, 0, picture.width, picture.height).data] };
  }, png);
  const url = jsQR(new Uint8ClampedArray(image.data), image.width, image.height)?.data;
  expect(url).toBe(`${PUBLIC}/take-home/patch--and--ring`);
  await click("Copy link");
  await page.getByText("Link copied").waitFor();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  await click("Print or save as PDF");
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed?: string }).printed), { timeout: 15_000 }).toBe("/take-home/patch--and--ring");
  await click("End session");
  await page.getByRole("heading", { name: "What would you like to show?" }).waitFor();
}, 60_000);

test("the patient's phone opens straight on the guide, with no way back to the visit", async () => {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.goto(`${PUBLIC}/take-home/patch--and--ring`);
  await phone.locator('[data-handout="approved"]').waitFor();
  const text = await phone.locator("main").innerText();
  expect(text).toContain("Title patch");
  expect(text).toContain("Fixture reviewer");
  expect(await phone.locator('a[href*="clinical"]:visible').count()).toBe(0);
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(await phone.title()).toBe("Take-home guide · Ova");
  await phone.close();
}, 30_000);

test("another address, the sample and odd links stay shut", async () => {
  expect(await status("sample")).toBe("none");
  expect(await status("ring--and--patch")).toBe("none");
  const elsewhere = await context.newPage();
  await elsewhere.goto(`${LOCAL}/clinical`);
  await elsewhere.getByRole("button", { name: "Title patch and Title ring" }).click();
  await elsewhere.getByRole("button", { name: "Take-home guide", exact: true }).click();
  await elsewhere.locator('[data-handoff="locked"]').waitFor();
  expect(await elsewhere.locator('[data-handoff="locked"]').innerText()).toMatch(/isn’t running at its public address/);
  expect(await elsewhere.getByRole("button", { name: /sample/ }).count()).toBe(0);
  await elsewhere.close();
}, 30_000);

test("withdrawing a guide closes the open screen, the code, the copy, the print and the old link at once", async () => {
  await page.goto(`${PUBLIC}/clinical`);
  await click("Title patch and Title ring");
  await click("Take-home guide");
  await page.locator('[data-handoff="ready"]').waitFor();
  await page.evaluate(() => navigator.clipboard.writeText("untouched"));
  writeRelease(FOLDER, { edit: (r) => void (r.guides.ring!.status = "withdrawn") });
  await click("Copy link");
  await page.locator('[data-handoff="locked"]').waitFor();
  expect(await page.locator('[data-handoff="locked"]').innerText()).toContain("Title ring: withdrawn.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("untouched");
  expect(await page.locator("[data-qr], [data-print-frame]").count()).toBe(0);
  expect(await status("patch--and--ring")).toBe("none");
  expect(await page.locator("main").innerText()).not.toContain("Title ring");
  expect(await status("ring")).toBe("none");
  expect(await status("patch")).toBe("approved");
}, 60_000);
