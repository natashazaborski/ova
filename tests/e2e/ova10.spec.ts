import { expect, test, type Page, type Route } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { answer, ask, askOva, card, fits, localOnly, menu, open, panel, picture, player, source } from "./helpers";

/**
 * The cases from Ova-10-Test-Cases.json that need a real page. The outside
 * service is always pretended here. Outcomes go to a private file for the
 * report: `node scripts/ova10-report.mjs`.
 */
const box = (page: Page) => page.getByRole("textbox", { name: "Your question" });
const about = (page: Page) => panel(page).locator("[data-ask-about]");
const wide = (page: Page) => page.viewportSize()!.width >= 1024;
const SHOTS = "content/drafts/ova10/screens";
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize()!.width}.png` });
/** Holds every question until it is let go, so a slow answer can be raced. */
async function hold(page: Page) {
  const held: Route[] = [];
  await page.route("**/api/ask", (r) => (r.request().method() === "POST" ? void held.push(r) : r.fallback()));
  return held;
}
/** Says yes to AI, as a visitor would. */
const allowAi = (page: Page) => panel(page).getByRole("button", { name: "Use AI", exact: true }).click();
/** A page where the AI is on. `reply` is what it wrote, already past the server's checks. */
type Fake = { text: string; next?: string[]; small?: boolean; kind?: string };
async function talking(page: Page, reply: (question: string, body: { history?: { q: string; a: string | null }[] }) => Fake) {
  const bodies: { question: string; mode: string; history?: { q: string; a: string | null }[] }[] = [];
  await page.route("**/api/ask", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { stage: "draft", groq: true, voice: "off", emergency: null } });
    const body = route.request().postDataJSON();
    bodies.push(body);
    const { text, next = [], small = false, kind } = reply(body.question, body);
    const { can: _can, ...context } = body.context;
    void _can;
    await route.fulfill({ json: { kind: kind ?? "answer", command: null, care: null, via: "groq", fellBack: false, stage: "draft", about: "The patch · How it works", message: null, chat: { text, next, small }, excerpts: small ? [] : [{ passageId: "fact.patch.how", source: "The patch", text: "A made-up fact for this test.", who: null, plain: null, href: "/birth-controls/patch#patch-how", find: [], references: [{ title: "Example page", publisher: "Example", url: "https://example.org/" }] }], deeper: [], deep: false, note: null, action: null, choices: [], links: [], context: { ...context, topic: "how" } } });
  });
  return bodies;
}

test.beforeEach(async ({ page }) => localOnly(page));
test.afterEach(async ({}, info) => {
  const id = /OVA10-\d{3}/.exec(info.title)?.[0];
  if (!id) return;
  const file = "content/drafts/ova10/browser.json";
  mkdirSync("content/drafts/ova10", { recursive: true });
  const all = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  all[id] = { ...all[id], [info.project.name]: { status: info.status, ms: info.duration, error: info.error?.message?.slice(0, 200) ?? null } };
  writeFileSync(file, JSON.stringify(all, null, 1));
});

test("OVA10-042 clinic mode has no AI, microphone or way to send a question", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => void (/api\/(ask|transcribe)|groq/.test(r.url()) && asked.push(r.url())));
  await page.goto("/clinical");
  await page.getByRole("button", { name: "Copper IUD and Hormonal IUD", exact: true }).click();
  await expect(player(page)).toBeVisible();
  await expect(page.getByRole("button", { name: /Ask Ova|voice|record|microphone/i })).toHaveCount(0);
  await player(page).locator(".explainer-picture").first().dblclick();
  await page.waitForTimeout(400);
  await expect(panel(page)).toHaveCount(0);
  expect(asked).toEqual([]);
});

test("OVA10-051 a slow patch answer never lands on the ring page", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  const held = await hold(page);
  await askOva(page);
  await box(page).fill("Show me where it enters.");
  await page.keyboard.press("Enter");
  await expect.poll(() => held.length).toBe(1);
  await page.evaluate(() => { const a = document.createElement("a"); a.href = "/birth-controls/ring"; a.textContent = "go"; document.querySelector("#main")!.prepend(a); });
  await page.goto("/birth-controls/ring");
  await expect(picture(page).first()).toBeVisible();
  const step = await player(page).getAttribute("data-step");
  await held[0].continue().catch(() => {});
  await page.waitForTimeout(700);
  await expect(answer(page)).toHaveCount(0);
  await expect(player(page)).toHaveAttribute("data-step", step!);
  await expect(page.locator("[data-ask-lit]")).toHaveCount(0);
});

test("OVA10-052 a cleared chat stays cleared, even when a late answer arrives or Back is pressed", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  await askOva(page);
  await ask(page, "How does it work?");
  const held = await hold(page);
  await box(page).fill("Explain this.");
  await page.keyboard.press("Enter");
  await expect.poll(() => held.length).toBe(1);
  await page.getByRole("button", { name: "Close Ask Ova" }).click();
  await askOva(page);
  await menu(page, "Clear conversation");
  await held[0].continue().catch(() => {});
  await page.waitForTimeout(600);
  await expect(answer(page)).toHaveCount(0);
  await expect(panel(page)).not.toContainText(/Explain this|How does it work\?.*Your ovaries/);
  await page.goto("/birth-controls");
  await page.goBack();
  await expect(picture(page).first()).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state]))).not.toMatch(/Explain this/);
});

test("OVA10-053 the next clinic visit starts with nothing from the last", async ({ page }) => {
  // A patient asked something on this device before the visit.
  await open(page, "/birth-controls/patch");
  await askOva(page);
  await ask(page, "How does it work?");
  await page.goto("/clinical");
  await page.getByRole("button", { name: "Patch and Vaginal ring", exact: true }).click();
  await page.getByRole("button", { name: "End session", exact: true }).click();
  await expect(page.locator("[data-clinic]")).toHaveAttribute("data-clinic", "start");
  await expect(page.locator("#main, main").first()).not.toContainText("How does it work?");
  await page.getByRole("link", { name: /^Exit/ }).click();
  await expect(page).not.toHaveURL(/clinical/);
  await expect(page.locator("[data-clinic]")).toHaveCount(0);
  await page.waitForLoadState("networkidle").catch(() => {});
  await askOva(page);
  await expect(panel(page)).toBeVisible();
  await expect(answer(page)).toHaveCount(0);
  // The box may suggest that question itself. Nothing of the last talk is there.
  await expect(panel(page).locator(".ask-mine")).toHaveCount(0);
  await expect(panel(page)).not.toContainText("Your ovaries store eggs");
});

test("OVA10-055 double-click a word, then ask: one box, no request until it is sent", async ({ page, isMobile }) => {
  test.skip(isMobile, "Touch has its own button. See 056.");
  await open(page, "/birth-controls/patch");
  let sent = 0;
  page.on("request", (r) => void (r.url().endsWith("/api/ask") && r.method() === "POST" && sent++));
  const word = page.locator('#patch-how [data-term="ovary"]').first();
  await word.dblclick();
  await expect(panel(page)).toHaveCount(1);
  await expect(about(page)).toHaveText("About: Ovaries");
  await page.waitForTimeout(400);
  expect(sent).toBe(0);
  const a = (await word.boundingBox())!, b = (await panel(page).boundingBox())!;
  expect(Math.min(Math.abs(b.y - (a.y + a.height)), Math.abs(a.y - (b.y + b.height)), Math.abs(b.x - (a.x + a.width)))).toBeLessThan(60);
  await ask(page, "what do these do?");
  expect(sent).toBe(1);
  await expect(answer(page)).toContainText(/store eggs|hold/);
  await expect(page.getByRole("textbox", { name: "Your question" })).toHaveCount(1);
  await shot(page, "055-ovaries");
});

test("OVA10-056 tap a word: its meaning first, then Ask about this", async ({ page, isMobile }) => {
  await open(page, "/birth-controls/patch");
  const word = page.locator('#patch-how [data-term="hormone"]').first();
  await (isMobile ? word.tap() : word.click());
  await expect(card(page)).toContainText("chemical message");
  await expect(panel(page)).toHaveCount(0);
  await card(page).getByRole("button", { name: /Ask/ }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(panel(page)).toHaveCount(1);
  await expect(about(page)).toContainText("Hormone");
  await shot(page, "056-hormones");
});

test("OVA10-057 keyboard only: open, ask, Escape, and back where you were", async ({ page }) => {
  await open(page, "/compare?a=patch&b=ring");
  await page.evaluate(() => scrollTo(0, 260));
  const y = await page.evaluate(() => scrollY);
  const button = page.getByRole("button", { name: "Ask Ova", exact: true });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(box(page)).toBeFocused();
  await page.keyboard.type("How does the patch get into my body?");
  await page.keyboard.press("Enter");
  await expect(answer(page)).toContainText(/skin/);
  await shot(page, "057-comparison");
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(button).toBeFocused();
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(wide(page) ? 4 : 400);
});

test("OVA10-058 only the corrected words are sent, and they decide the answer", async ({ page }) => {
  await open(page, "/compare?a=copper-iud&b=hormonal-iud");
  await askOva(page);
  const sent: string[] = [];
  page.on("request", (r) => void (r.url().endsWith("/api/ask") && r.method() === "POST" && sent.push(r.postData() ?? "")));
  // What a voice transcript would have put in the box, then the visitor's own fix.
  await box(page).fill("What happens to periods with the copper IUD?");
  await box(page).fill("What happens to periods with the hormonal IUD?");
  await page.keyboard.press("Enter");
  await expect(answer(page)).toContainText(/lighter/);
  await expect(answer(page)).not.toContainText(/heavier/);
  expect(sent).toHaveLength(1);
  expect(sent[0]).not.toContain("copper IUD?");
});

test("OVA10-059 without WebGL, the copper wire is still shown and labelled", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await localOnly(page);
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return /webgl/.test(kind) ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest); } as typeof real;
  });
  await open(page, "http://localhost:3000/birth-controls/copper-iud");
  await askOva(page);
  await ask(page, "Show me where the wire is.");
  await expect(player(page)).toHaveAttribute("data-step", "wire");
  await expect(answer(page)).toContainText(/copper/i);
  await expect(page.locator(".scene-label").first()).toBeVisible();
  await context.close();
});

test("OVA10-060 with less motion, the ring is shown as a still, and nothing plays", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await localOnly(page);
  await open(page, "http://localhost:3000/birth-controls/ring");
  await askOva(page);
  await ask(page, "Show me how the ring works.");
  await expect(player(page)).toHaveAttribute("data-step", /wall|ovary/);
  await page.waitForTimeout(700);
  await expect(player(page)).not.toHaveAttribute("data-playing", "true");
  await context.close();
});

test("a chat: what was said stays in sight, follow-ups remember it, and each answer has sources", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  const bodies = await talking(page, (q) => (/simply/.test(q) ? { text: "It usually keeps the egg in." } : /thanks/i.test(q) ? { text: "You’re welcome!", small: true } : { text: `The patch usually keeps your ovaries from letting an egg out. (${bodies.length})`, next: ["What happens to my periods?"] }));
  await askOva(page);
  await allowAi(page);
  await ask(page, "How does it work?");
  await expect(panel(page).locator("[data-ask-mode]")).toHaveText("AI");
  await expect(panel(page)).toContainText("Draft for clinical review. AI can make mistakes.");
  // It answers, and does not push another question.
  await expect(panel(page).getByRole("button", { name: "What happens to my periods?" })).toHaveCount(0);
  expect(bodies).toHaveLength(1);
  expect(bodies[0].history).toBeUndefined();
  await ask(page, "What happens to my periods?");
  await expect.poll(() => bodies.length).toBe(2);
  expect(bodies[1].history).toEqual([{ q: "How does it work?", a: "The patch usually keeps your ovaries from letting an egg out. (1)" }]);
  await expect(panel(page).getByText("How does it work?")).toHaveCount(1);
  await expect(panel(page)).toContainText("letting an egg out. (1)");
  await menu(page, "Say it more simply");
  await expect(answer(page)).toContainText("It usually keeps the egg in.");
  await source(page);
  await expect(answer(page).locator("[data-ask-deeper]")).toContainText("AI wrote the answer from the facts above");
  await shot(page, "chat");
  await ask(page, "thanks!");
  await expect(answer(page)).not.toContainText(/clinical review|Source/);
  // One conversation, all of it there.
  await expect(panel(page).locator(".ask-mine")).toHaveText(["How does it work?", "What happens to my periods?", "Say it more simply", "thanks!"]);
  await fits(page);
});

test("a care question is never passed on with the next one", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  const bodies = await talking(page, () => ({ text: "The patch usually keeps your ovaries from letting an egg out." }));
  await askOva(page);
  await allowAi(page);
  await ask(page, "How does it work?");
  await box(page).fill("I have diabetes, should I use it?");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-ask-care]")).toBeVisible();
  expect(bodies).toHaveLength(1);
  await ask(page, "What about periods?");
  expect(JSON.stringify(bodies[1])).not.toContain("diabetes");
});

test("the box to type in stays in reach while a long talk scrolls, at 390, 320 and tablet width", async ({ page }) => {
  for (const [width, height] of [[390, 844], [320, 640], [820, 1180]]) {
    await page.setViewportSize({ width, height });
    await open(page, "/birth-controls/patch");
    await talking(page, (q) => ({ text: `${q.includes("periods") ? "You might bleed a little between periods at first. That often settles after a few months. The bleeding in your patch-free week comes from the drop in hormones." : "The patch usually keeps your ovaries from letting an egg out."}`, next: ["What are the side effects?", "How long does one patch last?"] }));
    await askOva(page);
    await allowAi(page);
    for (const q of ["How does it work?", "What happens to my periods?", "How well does it work?"]) await ask(page, q);
    await expect(box(page)).toBeInViewport({ ratio: 1 });
    await expect(panel(page).locator(".ask-mine").last()).toBeInViewport();
    await fits(page, String(width));
    await shot(page, "long-talk");
  }
});
