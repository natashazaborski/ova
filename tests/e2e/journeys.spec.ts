import { expect, test, type Page } from "@playwright/test";
import { METHOD_IDS } from "../../src/lib/content/ids";
import { clock, control, more, open, player } from "./helpers";

test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

const slotsReady = (page: Page) => expect(page.getByRole("heading", { name: /Which two/ })).toBeVisible();

test("goal picker to comparison in four selections, to a guide, and back to the same place", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "I want to compare two methods" }).click();
  await slotsReady(page);
  const tiles = page.getByRole("list", { name: "Methods" });
  await tiles.getByRole("button", { name: "The combined pill" }).click();
  await tiles.getByRole("button", { name: "The copper IUD" }).click();
  await page.getByRole("link", { name: "Compare these two" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The combined pill or the copper IUD?");
  // One film, one line about the pair, both names on the picture, nothing to open first.
  await expect(player(page)).toHaveCount(1);
  await expect(page.locator("[data-takeaway]")).toContainText("every day");
  await expect(player(page).locator(".explainer-heads")).toHaveText(/The combined pill\s*The copper IUD/);

  await page.getByRole("button", { name: "Periods and cramps" }).click();
  await expect(player(page)).toHaveAttribute("data-step", "periods");
  await expect(page.locator('[data-criterion="periods"]')).toHaveAttribute("data-lit", "true");
  await expect(page).toHaveURL(/part=periods/);
  const link = page.getByRole("link", { name: "The copper IUD guide" });
  for (const back of ["link", "browser"] as const) {
    await link.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    await link.click();
    await expect(page.getByRole("heading", { level: 1, name: "The copper IUD", exact: true })).toBeVisible();
    if (back === "link") await page.getByRole("link", { name: "Back to comparison" }).click();
    else await page.goBack();
    await expect(link).toBeFocused();
    await expect.poll(() => page.evaluate((y) => Math.abs(scrollY - y), before)).toBeLessThan(6);
    await expect(player(page)).toHaveAttribute("data-step", "periods");
  }
});

test("the order picked changes nothing, and each scripted film tells every part to the end", async ({ page }) => {
  test.setTimeout(200_000);
  const films = { "combined-pill|copper-iud": ["routine", "procedure", "periods", "hormones", "recap"], "combined-pill|hormonal-iud": ["routine", "periods", "procedure", "hormones", "recap"], "patch|ring": ["delivery", "patch", "ring", "tradeoff", "recap"] };
  for (const [key, beats] of Object.entries(films)) {
    const [a, b] = key.split("|"), told: string[] = [];
    for (const order of [`a=${a}&b=${b}`, `a=${b}&b=${a}`]) {
      await open(page, `/compare?${order}`);
      told.push(await page.locator("main").innerText());
    }
    expect(told[0], key).toBe(told[1]);
    await more(page);
    await control(page, "Faster").click();
    const seen: string[] = [], { duration } = await clock(page);
    // As long as its recording, or a calm reading pace without one.
    expect(duration).toBeGreaterThanOrEqual(25);
    expect(duration).toBeLessThanOrEqual(60);
    await control(page, "Play").click();
    // Watched all the way through, in order, and only once.
    await expect.poll(async () => {
      const step = (await player(page).getAttribute("data-step"))!;
      if (seen.at(-1) !== step) seen.push(step);
      return (await clock(page)).playing;
    }, { timeout: 60_000, intervals: [250] }).toBe(false);
    expect(seen, key).toEqual(beats);
    await expect(player(page).locator("[data-caption]")).toHaveText(/\?$|want to talk about/);
  }
});

test("lenses appear only where both methods have something to say", async ({ page }) => {
  await open(page, "/compare?a=combined-pill&b=patch");
  const lens = (name: string) => page.getByRole("button", { name, exact: true });
  await expect(lens("Less to remember")).toBeVisible();
  await expect(lens("Avoiding a procedure")).toHaveCount(0);
  await open(page, "/compare?a=patch&b=implant");
  await expect(lens("Avoiding a procedure")).toBeVisible();
});

test("a pill or an IUD on its own asks which one", async ({ page }) => {
  await page.goto("/compare?a=pill&b=copper-iud");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Which pill do you mean?");
  await page.getByRole("link", { name: /The combined pill/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The combined pill or the copper IUD?");
  await page.goto("/compare?a=iud&b=hormonal-iud");
  // The one already chosen is not offered twice.
  await expect(page.locator("main").getByRole("link")).toHaveCount(1);
});

test("safety, results and STI lines are open for every pair, and the rest is one switch away", async ({ page }) => {
  await open(page, "/compare?a=copper-iud&b=condoms");
  await expect(page.locator("#compare-help")).toContainText("chest pain");
  for (const row of ["know", "check", "typical-use", "sti"]) await expect(page.locator(`[data-row="${row}"]`)).toBeVisible();
  const numbers = page.locator('[data-row="typical-use"]');
  await expect(numbers).toContainText(/External condoms\s*With typical use\s*87%[\s\S]*about 13 in 100 people[\s\S]*Internal condoms\s*With typical use\s*79%[\s\S]*about 21 in 100 people/);
  await expect(numbers).toContainText("99.2%");
  await expect(page.locator('[data-row="how"]')).toBeHidden();
  await page.getByRole("button", { name: /^See the science/ }).click();
  await expect(page.locator('[data-row="how"]')).toBeVisible();
});

test("replacing one method keeps the other", async ({ page }) => {
  await page.goto("/compare?a=copper-iud&b=hormonal-iud");
  await page.getByRole("link", { name: "Change methods" }).click();
  await slotsReady(page);
  await page.getByRole("button", { name: /^Second method/ }).click();
  await page.getByRole("list", { name: "Methods" }).getByRole("button", { name: "Condoms" }).click();
  await page.getByRole("link", { name: "Compare these two" }).click();
  // The page says "hormonal, then copper", so the second one is the copper IUD.
  await expect(page.locator("[data-compare]")).toHaveAttribute("data-compare", "hormonal-iud+condoms");
});

test("bad and repeated selections are explained", async ({ page }) => {
  await page.goto("/compare?a=copper-iud&b=copper-iud");
  await expect(page.getByText("The copper IUD was picked twice.")).toBeVisible();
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
  ["I’m thinking about birth control", /goal=considering/, "Which methods are you curious about?"],
  ["I use birth control now", /goal=using/, "Which method are you using?"],
  ["I want to compare two methods", /\/compare/, "Which two would you like to see side by side?"],
  ["I have an appointment coming up", /\/appointment/, "Questions for your visit"],
  ["Something else", /\/explore/, "What would help right now?"],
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
  await page.getByRole("link", { name: "I have a question", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Your question" })).toBeFocused();
  await expect(page).toHaveURL(/\/$/);
});

test("all 11 guides open from the catalogue links", async ({ page }) => {
  await page.goto("/birth-controls");
  for (const id of METHOD_IDS) await expect(page.locator(`main a[href="/birth-controls/${id}"]`)).toHaveCount(1);
  for (const id of METHOD_IDS) {
    expect((await page.goto(`/birth-controls/${id}`))?.status()).toBe(200);
    await expect(page.getByText("Draft for clinical review")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Risks and when to get help" })).toBeVisible();
    // One depth switch, one way to ask, no second bar of links, and no stacks of buttons.
    await expect(page.getByRole("button", { name: /^See the science/ })).toHaveCount(1);
    await expect(page.getByRole("button", { name: /Ask Ova|Ask about/ })).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "In this guide" })).toHaveCount(0);
    await expect(page.getByText(/Go deeper|^Show the /)).toHaveCount(0);
    for (const name of ["What you might like", "What can be tricky"]) await expect(page.getByRole("heading", { name })).toBeVisible();
    await noSidewaysScroll(page);
  }
});

test("the flat diagram names its parts, lights one, and quotes the guide", async ({ page, isMobile }) => {
  await open(page, "/birth-controls/copper-iud");
  await more(page);
  await page.getByRole("button", { name: "See a flat diagram" }).click();
  const stage = page.locator(".stage:visible"), spot = page.locator('[data-hotspot="coil"]:visible');
  await (isMobile ? spot.tap() : spot.click());
  await expect(stage).toHaveAttribute("data-target", "coil");
  await expect(page.locator(".stage-caption")).toContainText("Copper is harmful to sperm.");
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(stage).toHaveAttribute("data-target", "");
  await page.getByRole("button", { name: "Copper wire", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(stage).toHaveAttribute("data-target", "coil");
  await page.getByRole("button", { name: "Back to the animation" }).click();
  await expect(player(page).locator("svg[data-scene]")).toBeVisible();
});

test("the science switch opens the full guide's own words, once, for the whole page", async ({ page }) => {
  await open(page, "/birth-controls/combined-pill");
  const science = page.locator("[data-science]");
  await expect(science.first()).toBeHidden();
  await page.getByRole("button", { name: /^See the science/ }).click();
  for (const part of await science.all()) await expect(part).toBeVisible();
  await expect(page.locator("#combined-pill-how")).toContainText("first pass effect");
  await expect(player(page)).toHaveAttribute("data-explainer", "combined-pill.science");
  // The liver explains how it works. It is not sold as a benefit.
  await expect(page.locator(".guide-points")).not.toContainText(/liver/i);
});

test("choosing a method on the home page changes the words and the film together", async ({ page }) => {
  await open(page, "/");
  await expect(page.locator(".home-kicker")).toContainText("example");
  await expect(player(page)).toHaveAttribute("data-explainer", "patch");
  await page.getByRole("button", { name: "Change method" }).click();
  await page.getByRole("option", { name: "The copper IUD" }).click();
  await expect(player(page)).toHaveAttribute("data-explainer", "copper-iud");
  await expect(page.locator(".home-words")).toContainText("A small device with copper on it.");
  expect(await clock(page)).toMatchObject({ time: 0, playing: false });
  await control(page, "Play").click();
  await expect.poll(async () => (await clock(page)).time).toBeGreaterThan(0.5);
  await page.getByRole("link", { name: "Go deeper: the full guide to the copper IUD" }).click();
  await expect(page).toHaveURL(/copper-iud$/);
});

test("one bar on a phone, with every place in its menu", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones");
  await page.goto("/birth-controls/patch");
  await page.getByRole("button", { name: "Menu" }).click();
  const menu = page.getByRole("navigation", { name: "Main" }).last();
  for (const name of ["Birth controls", "Compare", "Anatomy", "Questions for a visit", "Search"]) await expect(menu.getByRole("link", { name })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Menu" })).toBeFocused();
  await page.getByRole("button", { name: "Menu" }).click();
  await menu.getByRole("link", { name: "Compare" }).click();
  await slotsReady(page);
  await expect(page.locator("#site-menu")).toHaveCount(0);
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
  await page.getByRole("button", { name: "The patch: How does it work? Add" }).click();
  await page.getByLabel("Write your own").fill("My own question");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Question 2" })).toHaveValue("My own question");
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  await page.reload();
  await expect(page.getByText("Questions you add will show up here.").filter({ visible: true })).toBeVisible();
});

test("every page fits at 320 px and with 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const paths = ["/", "/birth-controls", "/birth-controls/mini-pill", "/compare", "/compare?a=mini-pill&b=permanent", "/compare?a=copper-iud&b=hormonal-iud", "/anatomy", "/search", "/explore", "/appointment"];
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
