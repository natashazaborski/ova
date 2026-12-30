import { expect, test, type Page, type Route } from "@playwright/test";
import { answer, ask, askOva, card, clock, control, fits, localOnly, open, panel, part, picture, player } from "./helpers";

test.beforeEach(({ page }) => localOnly(page));

const marked = (page: Page) => page.evaluate(() => [...((CSS.highlights.get("ova-ask") ?? []) as Iterable<Range>)].map(String));
const about = (page: Page) => panel(page).locator("[data-ask-about]");
const box = (page: Page) => page.getByRole("textbox", { name: "Your question" });
const wide = (page: Page) => page.viewportSize()!.width >= 1024;
const term = (page: Page, section: string, id: string) => page.locator(`${section} [data-term="${id}"]`).first();
/** How much of the picture the box covers, 0 to 1. */
const covered = async (page: Page) => {
  const a = (await picture(page).boundingBox())!, b = (await panel(page).boundingBox())!;
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x), h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? (w * h) / (a.width * a.height) : 0;
};
const select = (page: Page, selector: string, text: string) =>
  page.locator(selector).filter({ hasText: text }).first().evaluate((el, wanted) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode() as Text; n; n = walker.nextNode() as Text) {
      const at = n.data.indexOf(wanted);
      if (at === -1) continue;
      const range = new Range();
      range.setStart(n, at);
      range.setEnd(n, at + wanted.length);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
      n.parentElement!.scrollIntoView({ block: "center" });
      return;
    }
  }, text);

test("one click opens a word's meaning, stops the picture on that frame, and Escape returns", async ({ page, isMobile }) => {
  await open(page, "/birth-controls/patch");
  await control(page, "Play").click();
  await page.waitForTimeout(700);
  const word = term(page, "[data-caption]", "hormone");
  await (isMobile ? word.tap() : word.click());
  await expect(card(page)).toBeVisible();
  const { time, playing } = await clock(page);
  expect(playing).toBe(false);
  await expect(card(page)).toContainText("tiny chemical message");
  await expect(card(page)).toContainText("The patch sends two hormones through your skin.");
  // No words to open inside the card, so it never leads to another card.
  await expect(card(page).locator("[data-term]")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await expect(word).toBeFocused();
  expect((await clock(page)).time).toBe(time);
  await page.keyboard.press("Enter");
  await expect(card(page)).toBeVisible();
  await page.mouse.click(5, 300);
  await expect(card(page)).toHaveCount(0);
});

test("ovaries: what they are, what they do, why it matters here, and the right picture", async ({ page, isMobile }) => {
  await open(page, "/birth-controls/patch");
  const word = term(page, "#patch-how", "ovary");
  await expect(word).toHaveText("ovaries");
  await word.scrollIntoViewIfNeeded();
  await (isMobile ? word.tap() : word.click());
  await expect(card(page)).toContainText("One of two small organs near the uterus.");
  await expect(card(page)).toContainText("Ovaries store eggs and make hormones.");
  await expect(card(page)).toContainText("The patch usually stops that egg from being released.");
  await card(page).getByRole("button", { name: "Show me" }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(player(page)).toHaveAttribute("data-step", "ovary");
  await expect(player(page).locator(".scene-label[data-lit]")).toHaveText("Ovary");
  await expect(picture(page)).toBeInViewport({ ratio: 0.5 });
  expect((await clock(page)).playing).toBe(false);
});

test("a double click asks in context, without a flash of the meaning, a lost selection or a request", async ({ page, isMobile }) => {
  test.skip(isMobile, "A double tap zooms. Touch has its own button.");
  await open(page, "/birth-controls/patch");
  let sent = 0, flashed = 0;
  page.on("request", (r) => void (r.url().endsWith("/api/ask") && r.method() === "POST" && sent++));
  await page.exposeFunction("sawCard", () => void (flashed += 1));
  await page.evaluate(() => new MutationObserver(() => document.querySelector("[data-term-card]") && (window as unknown as { sawCard: () => void }).sawCard()).observe(document.body, { childList: true, subtree: true }));
  await term(page, "#patch-how", "ovary").dblclick();
  await expect(about(page)).toHaveText("The patch · Ovaries");
  await page.waitForTimeout(500);
  expect([sent, flashed]).toEqual([0, 0]);
  expect((await page.evaluate(() => getSelection()!.toString())).trim()).toBe("ovaries");
  await panel(page).locator("[data-starter]").click();
  await expect(answer(page)).toContainText("One of two small organs");
  await expect(panel(page).locator("[data-starter]")).toHaveCount(0);

  // A plain word, a label on the drawing, then places that keep their own double click.
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await page.locator("#patch-help li", { hasText: "painful swollen leg" }).getByText("swollen").dblclick({ position: { x: 20, y: 8 } });
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await part(page, "The egg stays");
  await player(page).locator(".scene-label", { hasText: "Ovary" }).dblclick();
  await expect(about(page)).toHaveText("The patch · Ovary");
  await box(page).fill("some words here");
  await box(page).dblclick();
  await expect(box(page)).toHaveValue("some words here");
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await control(page, "More options").dblclick();
  await page.waitForTimeout(300);
  await expect(panel(page)).toHaveCount(0);
});

test("plain answers: ovaries, why the egg stays, then the ring", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  await askOva(page);
  await expect(panel(page).locator("[data-starter]")).toHaveCount(1);
  await ask(page, "What do ovaries do?");
  await expect(answer(page).locator("[data-ask-say]").first()).toHaveText(/^Ovaries store eggs and make hormones\./);
  await expect(player(page)).toHaveAttribute("data-step", "ovary");
  await ask(page, "Why doesn’t the egg come out?");
  await expect(answer(page)).toContainText("quick rise in a hormone called LH");
  await expect(player(page)).toHaveAttribute("data-explainer", "patch.science");
  await expect(player(page)).toHaveAttribute("data-step", "quiet");
  expect((await clock(page)).playing).toBe(false);
  // The picture and the answer can be read together.
  await expect.poll(() => covered(page)).toBeLessThan(wide(page) ? 0.02 : 0.15);
  await answer(page).getByRole("button", { name: "Play this part" }).click();
  await expect(player(page)).toHaveAttribute("data-playing", "true");
  await expect(player(page)).not.toHaveAttribute("data-playing", "true", { timeout: 15_000 });
  await expect(player(page)).toHaveAttribute("data-step", "quiet");
  await ask(page, "What about the ring?");
  await expect(answer(page)).toContainText("Hormones from the ring");
  // This page has no ring to show, so it offers the way to one.
  await expect(answer(page).getByRole("link", { name: "See both side by side" })).toBeVisible();
});

test("say it more simply, and where it comes from", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  await askOva(page);
  await ask(page, "How does it work?");
  const full = await answer(page).locator("[data-ask-say]").first().innerText();
  await answer(page).getByRole("button", { name: "Say it more simply" }).click();
  const simple = await answer(page).locator("[data-ask-say]").first().innerText();
  expect(simple.length).toBeLessThan(full.length);
  await box(page).fill("show me the science");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-ask-deeper]")).toContainText("The full guide says:");
  await answer(page).getByRole("link", { name: /^Source: The patch/ }).click();
  await expect.poll(async () => (await marked(page)).length).toBeGreaterThan(0);
  expect(page.url()).toMatch(/\/patch(#.*)?$/);
});

test("on a comparison, the ring keeps the topic and moves the one film", async ({ page }) => {
  await open(page, "/compare?a=patch&b=ring");
  await askOva(page);
  await ask(page, "How does the patch get into my body?");
  await expect(player(page)).toHaveAttribute("data-step", "patch");
  await ask(page, "What about the ring?");
  await expect(answer(page)).toContainText("wall of the vagina");
  await expect(player(page)).toHaveAttribute("data-step", "ring");
  await ask(page, "How do they compare on hormones?");
  await expect(answer(page)).toContainText("The patch");
  await expect(answer(page)).toContainText("The vaginal ring");
  expect(page.url()).toContain("a=patch&b=ring");
});

test("asks which IUD before saying anything about either", async ({ page }) => {
  await open(page, "/compare?a=copper-iud&b=hormonal-iud");
  await askOva(page);
  await ask(page, "This one?");
  await expect(answer(page)).toHaveAttribute("data-ask-answer", "clarify");
  await expect(answer(page).locator("[data-ask-deeper]")).toHaveCount(0);
  await answer(page).getByRole("button", { name: "The copper IUD" }).click();
  await expect(answer(page)).toContainText(/copper/i);
});

test("a selected phrase can be asked about with a visible button, and copying still works", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  await select(page, "#patch-use li", "one new patch each week");
  const button = page.locator("[data-ask-selection]");
  await expect(button).toBeVisible();
  expect(await page.evaluate(() => getSelection()!.toString())).toBe("one new patch each week");
  await button.click();
  await expect(about(page)).toContainText("One new patch each week");
  await about(page).getByRole("button", { name: /^Stop asking about/ }).click();
  await expect(about(page)).toHaveText(/^The patch/);
});

test("personal and urgent questions go to care at once, with the server down", async ({ page }) => {
  await page.goto("/birth-controls/combined-pill");
  await page.route("**/api/ask", (route) => route.abort());
  await askOva(page);
  await box(page).fill("I have chest pain");
  await page.keyboard.press("Enter");
  const care = page.locator("[data-ask-care]");
  await expect(care).toHaveAttribute("data-ask-care", "urgent", { timeout: 1000 });
  await expect(care.getByRole("link", { name: "Call 911" })).toHaveAttribute("href", "tel:911");
  await expect(care.getByRole("link", { name: /Health811/ })).toBeVisible();
  await box(page).fill("Which should I use given my medical history?");
  await page.keyboard.press("Enter");
  await expect(care).toHaveAttribute("data-ask-care", "personal");
  await care.getByRole("button", { name: "Save this for a visit" }).click();
  await care.getByRole("link", { name: "See your list" }).click();
  await expect(page.getByLabel("Question 1", { exact: true })).toHaveValue("Which should I use given my medical history?");
});

test("choosing another kind drops a slow answer, and keeps the question", async ({ page }) => {
  await open(page, "/birth-controls/mini-pill");
  await askOva(page);
  const held: Route[] = [];
  await page.route("**/api/ask", (route) => (route.request().method() === "POST" ? void held.push(route) : route.fallback()));
  await box(page).fill("Does it stop ovulation?");
  await page.keyboard.press("Enter");
  await expect.poll(() => held.length).toBe(1);
  await player(page).getByRole("button", { name: "Drospirenone", exact: true }).evaluate((el: HTMLElement) => el.click());
  await expect(panel(page).getByRole("alert")).toContainText("Ask again");
  await expect(box(page)).toHaveValue("Does it stop ovulation?");
  await held[0].continue().catch(() => {});
  await page.waitForTimeout(600);
  await expect(answer(page)).toHaveCount(0);
  await expect(player(page)).toHaveAttribute("data-explainer", "mini-pill.drospirenone");
  // Closing mid-request drops it too.
  await box(page).press("Enter");
  await expect.poll(() => held.length).toBe(2);
  await page.getByRole("button", { name: "Close Ask Ova" }).click();
  await held[1].continue().catch(() => {});
  await page.waitForTimeout(400);
  await expect(panel(page)).toHaveCount(0);
  expect(await marked(page)).toEqual([]);
});

test("a server fault, and a request that never ends, both keep the question", async ({ page }) => {
  await page.goto("/birth-controls/shot");
  await page.route("**/api/ask", (route) => (route.request().method() === "POST" ? route.fulfill({ status: 500, json: { error: "failed" } }) : route.fallback()));
  await askOva(page);
  await box(page).fill("How effective is it?");
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("alert")).toContainText("try again");
  await expect(panel(page).getByRole("alert")).not.toContainText(/500|failed|error/i);
  await expect(box(page)).toHaveValue("How effective is it?");
  await page.unroute("**/api/ask");
  await page.route("**/api/ask", () => {});
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("alert")).toContainText("try again", { timeout: 12_000 });
  await expect(box(page)).toHaveValue("How effective is it?");
});

test("when the AI service is down, Ova says so and answers itself (mocked)", async ({ page }) => {
  await page.route("**/api/ask", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { stage: "draft", groq: true, voice: "off", emergency: null } });
    // The browser asks for the AI service. The reply is Ova's own, marked as a fallback.
    expect(route.request().postDataJSON().mode).toBe("groq");
    const response = await route.fetch({ postData: JSON.stringify({ ...route.request().postDataJSON(), mode: "local" }) });
    await route.fulfill({ response, json: { ...(await response.json()), fellBack: true } });
  });
  await open(page, "/birth-controls/patch");
  await askOva(page);
  await expect(panel(page)).toContainText("Your question goes to Groq");
  await ask(page, "How does it work?");
  await expect(answer(page).locator("[data-fell-back]")).toContainText("isn’t available right now");
  await expect(answer(page)).toContainText("Your ovaries store eggs.");
});

test("every guide answers how it works on its own figure", async ({ page }) => {
  test.setTimeout(240_000);
  const steps: Record<string, string> = { "combined-pill": "ovary", patch: "ovary", ring: "ovary", "mini-pill": "mucus", shot: "ovary", implant: "ovary", "hormonal-iud": "mucus", "copper-iud": "sperm", condoms: "hold", emergency: "delay", permanent: "stop" };
  for (const [id, step] of Object.entries(steps)) {
    await open(page, `/birth-controls/${id}`);
    await askOva(page);
    await ask(page, "How does it work?");
    await expect(player(page), id).toHaveAttribute("data-step", step);
    await expect(answer(page)).toContainText("Draft, not clinically reviewed.");
    await page.getByRole("button", { name: "Close Ask Ova" }).click();
  }
});

test("shows the copper winding, then offers 3D", async ({ page }) => {
  await open(page, "/birth-controls/copper-iud");
  await askOva(page);
  await ask(page, "Where is the copper?");
  await answer(page).getByRole("button", { name: "Show in 3D" }).click();
  await expect(page.locator("canvas")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(".viewer")).toHaveAttribute("data-target", "coil");
});

test("the Anatomy page answers with its own drawings", async ({ page }) => {
  await open(page, "/anatomy");
  await askOva(page);
  await ask(page, "Where is the cervix?");
  await expect(page.locator('.stage[data-subject="anatomy"]')).toHaveAttribute("data-target", "cervix");
  await page.getByRole("button", { name: "Close Ask Ova" }).click();
  await page.locator("#cycle").scrollIntoViewIfNeeded();
  await askOva(page);
  await ask(page, "When does ovulation happen?");
  await expect(answer(page)).toContainText("It can’t predict yours");
});

test("reduced motion offers a still picture, and never plays", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await localOnly(page);
  await open(page, "http://localhost:3000/birth-controls/copper-iud");
  await askOva(page);
  await ask(page, "How does it work?");
  await expect(player(page)).toHaveAttribute("data-step", "sperm");
  await expect(answer(page).getByRole("button", { name: "Play this part" })).toHaveCount(0);
  await context.close();
});

test("keeps nothing: no question in the address, storage or a reload", async ({ page }) => {
  await page.goto("/birth-controls/ring");
  await askOva(page);
  await ask(page, "How does it get into my body?");
  expect(page.url()).not.toContain("body");
  expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]))).not.toMatch(/body\?/);
  await ask(page, "Does it stop ovulation?");
  await expect(panel(page).getByText("Earlier questions (1)")).toBeVisible();
  await panel(page).getByRole("button", { name: "Clear conversation" }).click();
  await expect(answer(page)).toHaveCount(0);
  await page.reload();
  await expect(panel(page)).toHaveCount(0);
});

test("works by keyboard, at 200% text and at 320 pixels, without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ["/", "/birth-controls/mini-pill", "/compare?a=mini-pill&b=permanent", "/anatomy", "/appointment"]) {
    await page.goto(path);
    await page.addStyleTag({ content: "html{font-size:200%}" });
    const header = page.getByRole("button", { name: "Ask Ova", exact: true });
    await expect(header).toBeInViewport();
    await header.focus();
    await page.keyboard.press("Enter");
    await expect(box(page)).toBeFocused();
    await fits(page, path);
    await page.keyboard.press("Escape");
    await expect(header).toBeFocused();
  }
});
