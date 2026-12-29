import { expect, test, type Page } from "@playwright/test";
import { METHOD_IDS } from "../../src/lib/content/ids";

test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

const slotsReady = (page: Page) => expect(page.getByRole("heading", { name: /Which two/ })).toBeVisible();

const methodSwitch = (page: Page) => page.getByRole("group", { name: "Method shown" });
const stage = (page: Page) => page.locator(".stage:visible");

test("goal picker to comparison in four selections, then back to the same place", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "I want to compare my options." }).click();
  await slotsReady(page);
  const tiles = page.getByRole("list", { name: "Methods" });
  await tiles.getByRole("button", { name: "Copper IUD" }).click();
  await tiles.getByRole("button", { name: "Hormonal IUD" }).click();
  await page.getByRole("link", { name: "Compare these two" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Copper IUD and Hormonal IUD" })).toBeVisible();
  // A benefit and a trade-off for each, with nothing to open first.
  for (const text of ["Hormone-free", "Often lighter periods", "Heavier periods and more cramps", "Spotting in early months"]) await expect(page.getByText(text, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Cycle changes" }).click();
  await methodSwitch(page).getByRole("button", { name: "Hormonal IUD" }).click();
  await expect(page).toHaveURL(/topic=cycle&show=hormonal-iud/);

  const link = page.getByRole("link", { name: "Hormonal IUD guide" });
  for (const back of ["link", "browser"] as const) {
    await page.locator('[data-row="cycle"]').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 200));
    await expect(link).toHaveAttribute("href", /row=cycle#hormonal-iud-cycle$/);
    const before = await page.evaluate(() => scrollY);
    expect(before).toBeGreaterThan(200);
    await link.click();
    await expect(page.getByRole("heading", { level: 1, name: "Hormonal IUD", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Changes to your cycle" })).toBeInViewport();
    if (back === "link") await page.getByRole("link", { name: "Back to comparison" }).click();
    else await page.goBack();
    await expect(link).toBeFocused();
    await expect.poll(() => page.evaluate((y) => Math.abs(scrollY - y), before)).toBeLessThan(4);
    await expect(page.getByRole("button", { name: "Cycle changes" })).toHaveAttribute("aria-pressed", "true");
    await expect(methodSwitch(page).getByRole("button", { name: "Hormonal IUD" })).toHaveAttribute("aria-pressed", "true");
  }
  // Even after a reload, the comparison comes back as it was.
  await page.reload();
  await expect(stage(page)).toHaveAttribute("data-target", "lining");
});

test("switching methods holds the point of comparison", async ({ page }) => {
  await page.goto("/compare?a=copper-iud&b=hormonal-iud");
  const answer = (id: string) => page.locator(`[data-answer="${id}"]:visible`);
  await expect(stage(page)).toHaveAttribute("data-target", "coil");
  await expect(answer("copper-iud")).toHaveAttribute("data-lit", "true");
  await methodSwitch(page).getByRole("button", { name: "Hormonal IUD" }).click();
  await expect(stage(page)).toHaveAttribute("data-target", "reservoir");
  await page.getByRole("button", { name: "Cycle changes" }).click();
  await expect(stage(page)).toHaveAttribute("data-target", "lining");
  await expect(answer("hormonal-iud")).toContainText("very thin");
  await expect(answer("hormonal-iud")).toHaveAttribute("data-lit", "true");
  await methodSwitch(page).getByRole("button", { name: "Copper IUD" }).click();
  await expect(stage(page)).toHaveAttribute("data-target", "lining");
  await expect(stage(page)).toHaveAttribute("data-subject", "copper-iud");
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(stage(page)).toHaveAttribute("data-target", "");
  await expect(stage(page)).toHaveAttribute("data-view", "object");
});

test("a topic with no drawing says so and keeps the text", async ({ page }) => {
  await page.goto("/compare?a=condoms&b=patch&topic=cycle&show=condoms");
  await expect(page.getByText("There is no drawing for this topic.")).toBeVisible();
  await expect(page.locator('[data-answer="condoms"]:visible')).toContainText("No change");
});

test("replacing one method keeps the other", async ({ page }) => {
  await page.goto("/compare?a=copper-iud&b=hormonal-iud");
  await page.getByRole("link", { name: "Change methods" }).click();
  await slotsReady(page);
  await page.getByRole("button", { name: /^Second method/ }).click();
  await page.getByRole("list", { name: "Methods" }).getByRole("button", { name: "Condoms" }).click();
  await page.getByRole("link", { name: "Compare these two" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Copper IUD and Condoms" })).toBeVisible();
  const row = page.getByRole("region", { name: "Pregnancies with typical use" });
  await expect(row.getByRole("listitem").filter({ hasText: "External" })).toContainText("13");
  await expect(row.getByRole("listitem").filter({ hasText: "Internal" })).toContainText("21");
});

test("bad and repeated selections are explained", async ({ page }) => {
  await page.goto("/compare?a=copper-iud&b=copper-iud");
  await expect(page.getByText("Copper IUD was picked twice.")).toBeVisible();
  await page.goto("/compare?a=nonsense&b=patch");
  await expect(page.getByText("a method called “nonsense”")).toBeVisible();
  await page.goto("/birth-controls/nonsense");
  await expect(page.getByRole("heading", { name: "We couldn’t find that page" })).toBeVisible();
});

test("emergency contraception is never ranked by year", async ({ page }) => {
  await page.goto("/compare?a=emergency&b=patch");
  await expect(page.getByRole("heading", { name: "These two have different purposes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pregnancies with typical use" })).toHaveCount(0);
});

const INTENTS: [string, RegExp, string][] = [
  ["I’m considering birth control.", /goal=considering/, "Which methods are you curious about?"],
  ["I’m currently using birth control.", /goal=using/, "Which method are you using?"],
  ["I want to compare my options.", /\/compare/, "Which two would you like to see side by side?"],
  ["I’m preparing for an appointment.", /\/appointment/, "Questions for your visit"],
  ["Other", /\/explore/, "What would help right now?"],
];

test("all six starting choices work", async ({ page }) => {
  for (const [choice, url, heading] of INTENTS) {
    await page.goto("/");
    await page.getByRole("link", { name: choice, exact: true }).click();
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
  // The sixth opens the question box right there.
  await page.goto("/");
  await page.getByRole("link", { name: "I have a specific question.", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Your question" })).toBeFocused();
  await expect(page).toHaveURL(/\/$/);
});

test("all 11 guides open from the catalogue links", async ({ page }) => {
  await page.goto("/birth-controls");
  for (const id of METHOD_IDS) await expect(page.locator(`main a[href="/birth-controls/${id}"]`)).toHaveCount(1);
  for (const id of METHOD_IDS) {
    expect((await page.goto(`/birth-controls/${id}`))?.status()).toBe(200);
    await expect(page.getByText("Draft · Not clinically reviewed")).toBeVisible();
    await expect(page.getByRole("heading", { name: "When to get help" })).toBeVisible();
    // Core answers are never behind a disclosure.
    expect(await page.locator("article details").count()).toBeLessThanOrEqual(4);
    await noSidewaysScroll(page);
  }
});

test("text button, hotspot and label all light the same part and sentence", async ({ page, isMobile }) => {
  await page.goto("/birth-controls/copper-iud");
  const sentence = page.locator(".passage", { hasText: "Copper is harmful to sperm." });
  await page.getByRole("button", { name: "Show the copper wire" }).click();
  await expect(stage(page)).toHaveAttribute("data-target", "coil");
  await expect(sentence).toHaveAttribute("data-active", "true");
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(stage(page)).toHaveAttribute("data-target", "");
  await expect(sentence).not.toHaveAttribute("data-active", "true");

  const spot = page.locator('[data-hotspot="coil"]:visible');
  await (isMobile ? spot.tap() : spot.click());
  await expect(stage(page)).toHaveAttribute("data-target", "coil");
  await page.getByRole("button", { name: "Reset" }).click();
  await page.getByRole("button", { name: "Copper wire", exact: true }).click();
  await expect(sentence).toHaveAttribute("data-active", "true");
});

test("the lining opens a cutaway by keyboard and returns to reading", async ({ page, isMobile }) => {
  await page.goto("/birth-controls/hormonal-iud");
  const trigger = page.getByRole("button", { name: "Show the uterine lining" });
  await trigger.scrollIntoViewIfNeeded();
  await trigger.focus();
  const before = await page.evaluate(() => scrollY);
  await page.keyboard.press("Enter");
  await expect(stage(page)).toHaveAttribute("data-view", "body");
  await expect(page.locator('[data-highlight="lining"]')).toHaveCount(1);
  await expect(page.locator(".passage[data-active]")).toContainText("very thin");
  if (isMobile) await page.getByRole("button", { name: "Return to reading" }).click();
  else await page.keyboard.press("Enter");
  await expect(trigger).toBeFocused();
  await expect(page.locator(".passage[data-active]")).toHaveCount(0);
  expect(Math.abs((await page.evaluate(() => scrollY)) - before)).toBeLessThan(4);
});

test("a glossary term opens beside itself", async ({ page }) => {
  await page.goto("/birth-controls/combined-pill");
  const term = page.getByRole("button", { name: "hypothalamus" });
  await term.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("note")).toContainText("A control centre in the brain.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("note")).toHaveCount(0);
});

test("search finds everyday words and lays results out properly", async ({ page }) => {
  await page.goto("/search");
  await page.locator("main input").fill("plan b");
  const result = page.getByRole("list", { name: "Results" }).getByRole("link", { name: /Emergency contraception/ });
  await expect(result).toBeVisible();
  expect((await result.boundingBox())!.height).toBeLessThan(200);
  await result.click();
  await expect(page).toHaveURL(/birth-controls\/emergency/);
});

test("appointment questions stay in memory only", async ({ page }) => {
  await page.goto("/appointment?method=patch");
  await page.getByRole("button", { name: "Patch: How does it work? Add" }).click();
  await page.getByLabel("Write your own").fill("My own question");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Question 2" })).toHaveValue("My own question");
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  await page.reload();
  await expect(page.getByText("Questions you add will show up here.").filter({ visible: true })).toBeVisible();
});

test("the opening objects move with scroll and hold still for reduced motion", async ({ page }) => {
  await page.goto("/");
  const hero = page.getByTestId("hero-composition");
  const separation = () => hero.evaluate((el) => Number(getComputedStyle(el).getPropertyValue("--e")));
  await page.evaluate(() => scrollTo(0, innerHeight));
  await expect.poll(separation).toBe(1);
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(separation).toBe(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => scrollTo(0, innerHeight));
  await expect.poll(separation).toBe(0);
});

test("every page fits at 320 px and with 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const paths = ["/", "/birth-controls", "/birth-controls/mini-pill", "/compare", "/compare?a=mini-pill&b=permanent", "/compare?a=copper-iud&b=hormonal-iud&topic=cycle", "/anatomy", "/search", "/explore", "/appointment"];
  for (const path of paths) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await noSidewaysScroll(page);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of paths) {
    await page.goto(path);
    await page.addStyleTag({ content: "html{font-size:200%!important}" });
    await noSidewaysScroll(page);
  }
});

test("keyboard focus is visible and the skip link works", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  expect(await skip.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});
