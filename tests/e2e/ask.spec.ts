import { expect, test, type Page, type Route } from "@playwright/test";

/** Ordinary tests never reach Groq, even when a key is set on this machine. */
test.beforeEach(async ({ page }) => {
  await page.route("**/api/ask", (route) => (route.request().method() === "GET" ? route.fulfill({ json: { stage: "draft", groq: false, voice: "off", emergency: null } }) : route.continue()));
});

const panel = (page: Page) => page.locator("[data-ask-panel]");
const answer = (page: Page) => page.locator("[data-ask-answer]");
const marked = (page: Page) => page.evaluate(() => [...((CSS.highlights.get("ova-ask") ?? []) as Iterable<Range>)].map(String));
const mechanism = (page: Page) => page.locator('[data-row="mechanism"]');
const player = (page: Page) => page.locator(".explainer:visible");
const wide = (page: Page) => page.viewportSize()!.width >= 1024;
async function ask(page: Page, question: string) {
  await page.getByRole("textbox", { name: "Your question" }).fill(question);
  await page.keyboard.press("Enter");
  await expect(panel(page).getByText(question, { exact: true }).first()).toBeVisible();
  await expect(panel(page).locator("[aria-busy=true]")).toHaveCount(0);
}
async function openPair(page: Page, a: string, b: string) {
  await page.goto(`/compare?a=${a}&b=${b}`);
  await expect(mechanism(page).locator("svg[data-scene]")).toBeVisible();
}
const askAbout = (page: Page, label: string) => page.getByRole("button", { name: `Ask about ${label}` }).click();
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

test("patch, then ring, then back to where you were reading", async ({ page }) => {
  await openPair(page, "patch", "ring");
  await mechanism(page).getByRole("group", { name: "Method playing" }).getByRole("button", { name: "Patch" }).click();
  const button = page.getByRole("button", { name: "Ask about how they work" });
  await button.scrollIntoViewIfNeeded();
  const start = await page.evaluate(() => scrollY);
  await button.click();
  await expect(panel(page).locator("[data-ask-about]")).toHaveText("Patch · How it works");
  await expect(page.getByRole("textbox", { name: "Your question" })).toBeFocused();

  await ask(page, "How does it get into my body?");
  await expect(answer(page)).toContainText("through the skin straight into the blood");
  await expect(player(page)).toHaveAttribute("data-step", "skin");
  await expect(player(page)).not.toHaveAttribute("data-playing", "true");
  await expect.poll(() => marked(page)).toEqual([expect.stringMatching(/through the skin/)]);
  await expect(answer(page).getByRole("link", { name: /^Source: Patch/ })).toBeVisible();

  await answer(page).getByRole("button", { name: "Play this step" }).click();
  await expect(player(page)).toHaveAttribute("data-playing", "true");
  // It stops at the end of the step it was asked for.
  await expect(player(page)).not.toHaveAttribute("data-playing", "true", { timeout: 15_000 });
  await expect(player(page)).toHaveAttribute("data-step", "skin");

  await ask(page, "What about the ring?");
  await expect(player(page)).toHaveAttribute("data-explainer", "ring");
  await expect(player(page)).toHaveAttribute("data-step", "wall");
  await expect.poll(() => marked(page)).toEqual([expect.stringMatching(/vaginal wall/)]);
  await expect(page.locator("[data-mechanism]")).toHaveCount(2);
  expect(page.url()).toContain("a=patch&b=ring");
  // The picture and the answer can be read together.
  const picture = (await player(page).locator("svg[data-scene]").boundingBox())!, box = (await panel(page).boundingBox())!;
  if (wide(page)) expect(picture.x + picture.width).toBeLessThanOrEqual(box.x);
  else expect(picture.y + picture.height).toBeLessThanOrEqual(box.y + 12);

  await answer(page).getByRole("button", { name: "Back to comparison" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(player(page)).toHaveAttribute("data-explainer", "patch");
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(start - 40);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(start + 40);
  await expect(button).toBeFocused();
  expect(await marked(page)).toEqual([]);
});

test("asks which IUD before saying anything about either", async ({ page }) => {
  await openPair(page, "copper-iud", "hormonal-iud");
  await askAbout(page, "how they work");
  await ask(page, "This one?");
  await expect(answer(page)).toHaveAttribute("data-ask-answer", "clarify");
  await expect(answer(page).getByRole("link", { name: /Source/ })).toHaveCount(0);
  await answer(page).getByRole("button", { name: "Copper IUD" }).click();
  await expect(answer(page)).toContainText("Copper is harmful to sperm");
  await expect(player(page)).toHaveAttribute("data-explainer", "copper-iud");
});

test("a selected word stays selected, and can be asked about", async ({ page }) => {
  await page.goto("/birth-controls/patch");
  await expect(page.locator(".passage").first()).toBeVisible();
  let sent = 0;
  page.on("request", (r) => void (r.url().endsWith("/api/ask") && r.method() === "POST" && sent++));
  if (wide(page)) await page.locator(".passage", { hasText: "ovulation" }).first().getByText("ovulation", { exact: true }).dblclick();
  else await select(page, ".passage", "ovulation");
  const button = page.locator("[data-ask-selection]");
  await expect(button).toBeVisible();
  expect((await page.evaluate(() => getSelection()!.toString())).trim()).toBe("ovulation");
  expect(sent).toBe(0);
  await page.keyboard.press("Escape");
  await expect(button).toHaveCount(0);

  await page.evaluate(() => getSelection()!.removeAllRanges());
  await select(page, ".passage", "ovulation");
  await button.click();
  await expect(panel(page).locator("[data-ask-about]")).toContainText("“ovulation”");
  expect(sent).toBe(0);
  await page.getByRole("button", { name: "What does this mean?" }).click();
  await expect(answer(page)).toContainText("When an ovary releases an egg.");
  await answer(page).getByRole("button", { name: "Go deeper" }).click();
  await expect(page.locator("[data-ask-deeper]")).toContainText("oocyte");
  await page.getByRole("textbox", { name: "Your question" }).press("Escape");
  await expect(panel(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
});

test("half of a two-word term asks about the whole term", async ({ page }) => {
  await page.goto("/birth-controls/patch");
  await select(page, ".passage", "mucus");
  await page.locator("[data-ask-selection]").click();
  await expect(panel(page).locator("[data-ask-about]")).toContainText("“cervical mucus”");
  await page.getByRole("button", { name: "What does this mean?" }).click();
  await expect(answer(page)).toContainText("Fluid at the opening of the uterus.");
});

test("personal and urgent questions go to care at once, with the server down", async ({ page }) => {
  await page.goto("/birth-controls/combined-pill");
  await page.route("**/api/ask", (route) => route.abort());
  await page.getByRole("button", { name: "Ask Ova", exact: true }).click();
  await page.getByRole("textbox", { name: "Your question" }).fill("I have chest pain");
  await page.keyboard.press("Enter");
  const care = page.locator("[data-ask-care]");
  await expect(care).toHaveAttribute("data-ask-care", "urgent", { timeout: 1000 });
  await expect(care.getByRole("link", { name: "Call 911" })).toHaveAttribute("href", "tel:911");
  await expect(care.getByRole("link", { name: /Health811/ })).toBeVisible();

  await page.getByRole("textbox", { name: "Your question" }).fill("Which should I use given my medical history?");
  await page.keyboard.press("Enter");
  await expect(care).toHaveAttribute("data-ask-care", "personal");
  await care.getByRole("button", { name: "Save this for a visit" }).click();
  await care.getByRole("link", { name: "See your list" }).click();
  await expect(page.getByLabel("Question 1", { exact: true })).toHaveValue("Which should I use given my medical history?");
});

test("a late answer never moves a figure the reader has changed", async ({ page }) => {
  await openPair(page, "patch", "ring");
  await mechanism(page).getByRole("group", { name: "Method playing" }).getByRole("button", { name: "Patch" }).click();
  await askAbout(page, "how they work");
  const held: Route[] = [];
  await page.route("**/api/ask", (route) => (route.request().method() === "POST" ? void held.push(route) : route.fallback()));
  await page.getByRole("textbox", { name: "Your question" }).fill("How does it get into my body?");
  await page.keyboard.press("Enter");
  await expect.poll(() => held.length).toBe(1);
  await mechanism(page).getByRole("group", { name: "Method playing" }).getByRole("button", { name: "Vaginal ring" }).evaluate((el: HTMLElement) => el.click());
  await expect(panel(page).getByRole("alert")).toContainText("switched methods");
  await expect(page.getByRole("textbox", { name: "Your question" })).toHaveValue("How does it get into my body?");
  await held[0].continue().catch(() => {});
  await page.waitForTimeout(600);
  await expect(answer(page)).toHaveCount(0);
  await expect(player(page)).toHaveAttribute("data-explainer", "ring");

  // Clearing mid-request drops it too.
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "Your question" }).focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => held.length).toBeGreaterThan(1);
  await page.getByRole("button", { name: "Close Ask Ova" }).click();
  await held.at(-1)!.continue().catch(() => {});
  await page.waitForTimeout(400);
  await expect(panel(page)).toHaveCount(0);
  expect(await marked(page)).toEqual([]);
});

test("keeps the question when the server fails", async ({ page }) => {
  await page.goto("/birth-controls/shot");
  await page.route("**/api/ask", (route) => (route.request().method() === "POST" ? route.fulfill({ status: 500, json: { error: "failed" } }) : route.fallback()));
  await askAbout(page, "The numbers");
  await page.getByRole("textbox", { name: "Your question" }).fill("How effective is it?");
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("alert")).toContainText("try again");
  await expect(page.getByRole("textbox", { name: "Your question" })).toHaveValue("How effective is it?");
});

test("sources lead to the original sentence", async ({ page }) => {
  await page.goto("/birth-controls/patch");
  await askAbout(page, "How it works");
  await ask(page, "How does it get into my body?");
  await answer(page).getByRole("link", { name: /^Source/ }).click();
  await expect.poll(() => marked(page)).toEqual([expect.stringMatching(/skipping the liver/)]);
  // The sentence sits in a folded section, which has opened.
  await expect(page.locator(".passage", { hasText: "skipping the liver" })).toBeInViewport();
  expect(page.url()).toMatch(/\/patch$/);

  await ask(page, "Does the shot stop ovulation?");
  await expect(answer(page).getByRole("link", { name: "Compare Patch and Depo-Provera shot" })).toBeVisible();
  expect(page.url()).toMatch(/\/patch$/);
  await answer(page).getByRole("link", { name: /^Source: Depo/ }).click();
  await expect(page).toHaveURL(/\/shot#shot-how/);
  await expect.poll(() => marked(page)).toEqual([expect.stringMatching(/no egg is released/)]);
});

test("every guide answers how it works on its own figure", async ({ page }) => {
  test.setTimeout(240_000);
  const steps: Record<string, string> = { "combined-pill": "ovary", patch: "ovary", ring: "ovary", "mini-pill": "mucus", shot: "ovary", implant: "brain", "hormonal-iud": "mucus", "copper-iud": "sperm", condoms: "hold", emergency: "delay", permanent: "stop" };
  for (const [id, step] of Object.entries(steps)) {
    await page.goto(`/birth-controls/${id}`);
    await expect(player(page).locator("svg[data-scene]")).toBeVisible();
    await askAbout(page, "How it works");
    await ask(page, "How does it work?");
    await expect(player(page), id).toHaveAttribute("data-step", step);
    await expect.poll(async () => (await marked(page)).length, id).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Close Ask Ova" }).click();
  
  }
});

test("keeps the version on show, and never merges versions", async ({ page }) => {
  await page.goto("/birth-controls/mini-pill");
  await player(page).getByRole("button", { name: "Drospirenone", exact: true }).click();
  await askAbout(page, "How it works");
  await expect(panel(page).locator("[data-ask-about]")).toContainText("(drospirenone)");
  await ask(page, "Does it stop ovulation?");
  await expect(player(page)).toHaveAttribute("data-explainer", "mini-pill.drospirenone");
  await expect(player(page)).toHaveAttribute("data-step", "ovary");
});

test("shows the copper winding, then offers 3D", async ({ page }) => {
  await openPair(page, "copper-iud", "hormonal-iud");
  await askAbout(page, "the difference");
  await ask(page, "Where is the copper?");
  const stage = page.locator('[data-row="difference"] .stage');
  await expect(stage).toHaveAttribute("data-target", "coil");
  await answer(page).getByRole("button", { name: "Show in 3D" }).click();
  await expect(page.locator('[data-row="difference"] canvas')).toBeVisible({ timeout: 60_000 });
  await answer(page).getByRole("button", { name: "Back to comparison" }).click();
  await expect(stage).toBeVisible();
});

test("the Anatomy page answers with its own drawings", async ({ page }) => {
  await page.goto("/anatomy");
  await askAbout(page, "the anatomy drawing");
  await ask(page, "Where is the cervix?");
  await expect(page.locator('.stage[data-subject="anatomy"]')).toHaveAttribute("data-target", "cervix");
  await page.getByRole("button", { name: "Close Ask Ova" }).click();
  await askAbout(page, "the cycle");
  await ask(page, "When does ovulation happen?");
  await expect(answer(page)).toContainText("It can’t predict yours");
  await expect(player(page)).toHaveAttribute("data-step", "ovulation");
});

test("reduced motion and no WebGL still give a labelled still step", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.route("**/api/ask", (route) => (route.request().method() === "GET" ? route.fulfill({ json: { stage: "draft", groq: false, voice: "off", emergency: null } }) : route.continue()));
  await page.goto("http://localhost:3000/birth-controls/copper-iud");
  await askAbout(page, "How it works");
  await ask(page, "How does it work?");
  await expect(player(page)).toHaveAttribute("data-step", "sperm");
  await expect(answer(page).getByRole("button", { name: "Play this step" })).toHaveCount(0);
  await answer(page).getByRole("button", { name: "Show in 3D" }).click();
  await expect(page.locator('.stage[data-target="coil"]')).toBeVisible({ timeout: 20_000 });
  await context.close();
});

test("keeps nothing: no question in the address, storage or a reload", async ({ page }) => {
  await page.goto("/birth-controls/ring");
  await askAbout(page, "How it works");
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
    await expect(page.getByRole("textbox", { name: "Your question" })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
    await page.keyboard.press("Escape");
    await expect(header).toBeFocused();
  }
});

test("a first question about the other method keeps the step on screen, with the picture in view", async ({ page }) => {
  await openPair(page, "patch", "ring");
  await page.getByRole("group", { name: "Idea to compare" }).getByRole("button", { name: "Delivery" }).click();
  await askAbout(page, "how they work");
  await ask(page, "What about the ring?");
  await expect(player(page)).toHaveAttribute("data-explainer", "ring");
  await expect(player(page)).toHaveAttribute("data-step", "wall");
  await expect(answer(page)).toContainText("vaginal wall");
  // Most of the picture stays visible beside or above the answer.
  await expect.poll(() => player(page).locator("svg[data-scene]").evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThan(95);
  await answer(page).getByRole("button", { name: "Back to comparison" }).click();
  await expect(player(page)).toHaveAttribute("data-explainer", "patch");
  await expect(page.getByRole("group", { name: "Idea to compare" }).getByRole("button", { name: "Delivery" })).toHaveAttribute("aria-pressed", "true");
});
