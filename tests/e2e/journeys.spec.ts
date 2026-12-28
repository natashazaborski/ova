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

test("goal picker to comparison in four selections, then back to the same row", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "I want to compare my options." }).click();
  await slotsReady(page);
  const tiles = page.getByRole("list", { name: "Methods" });
  await tiles.getByRole("button", { name: "Copper IUD" }).click();
  await tiles.getByRole("button", { name: "Hormonal IUD" }).click();
  await page.getByRole("link", { name: "Compare these two" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Copper IUD and Hormonal IUD" })).toBeVisible();
  await expect(page.getByText("0.1 to 0.4")).toBeVisible();

  const link = page.getByRole("link", { name: "Hormonal IUD, Effect on your cycle" });
  for (const back of ["link", "browser"] as const) {
    await link.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    expect(before).toBeGreaterThan(200);
    await link.click();
    await expect(page.getByRole("heading", { level: 1, name: "Hormonal IUD", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "What might change?" })).toBeInViewport();
    if (back === "link") await page.getByRole("link", { name: "Back to comparison" }).click();
    else await page.goBack();
    await expect(link).toBeFocused();
    await expect.poll(() => page.evaluate((y) => Math.abs(scrollY - y), before)).toBeLessThan(4);
    await expect(page).toHaveURL(/a=copper-iud&b=hormonal-iud/);
  }
});

test("replacing one method keeps the other", async ({ page }) => {
  await page.goto("/compare?a=copper-iud&b=hormonal-iud");
  await page.getByRole("link", { name: "Change Hormonal IUD" }).click();
  await slotsReady(page);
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
  ["I have a specific question.", /\/search/, "What would you like to ask?"],
  ["Other", /\/explore/, "What would help right now?"],
];

test("all six starting choices work", async ({ page }) => {
  for (const [choice, url, heading] of INTENTS) {
    await page.goto("/");
    await page.getByRole("link", { name: choice, exact: true }).click();
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    if (choice.includes("specific question")) await expect(page.getByLabel("Search Ova", { exact: true }).and(page.locator("input"))).toBeFocused();
  }
});

test("all 11 guides open from the catalogue links", async ({ page }) => {
  await page.goto("/birth-controls");
  for (const id of METHOD_IDS) await expect(page.locator(`main a[href="/birth-controls/${id}"]`)).toHaveCount(1);
  for (const id of METHOD_IDS) {
    expect((await page.goto(`/birth-controls/${id}`))?.status()).toBe(200);
    await expect(page.getByText("Draft · Not clinically reviewed")).toBeVisible();
    await expect(page.getByRole("heading", { name: "When to get help" })).toBeVisible();
    await noSidewaysScroll(page);
  }
});

test("a diagram opens, responds to the keyboard and returns to reading", async ({ page }) => {
  await page.goto("/birth-controls/copper-iud");
  const trigger = page.getByRole("button", { name: "Show me on a diagram" });
  await trigger.scrollIntoViewIfNeeded();
  await trigger.focus();
  const before = await page.evaluate(() => scrollY);
  await page.keyboard.press("Enter");
  const cervix = page.getByRole("button", { name: "Cervix" });
  await cervix.focus();
  await page.keyboard.press("Enter");
  await expect(cervix).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Back to reading" }).click();
  await expect(trigger).toBeFocused();
  expect(Math.abs((await page.evaluate(() => scrollY)) - before)).toBeLessThan(4);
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
  const paths = ["/", "/birth-controls", "/birth-controls/mini-pill", "/compare", "/compare?a=mini-pill&b=permanent", "/anatomy", "/search", "/explore", "/appointment"];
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
