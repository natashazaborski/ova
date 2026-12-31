import { expect, test } from "@playwright/test";
import { control, fits, localOnly, open, player } from "./helpers";

test.beforeEach(({ page }) => localOnly(page));
const method = (page: import("@playwright/test").Page, id: string) => page.locator(`[data-home-method="${id}"]`);

test("shows one method, both figures and its film before any scrolling", async ({ page }) => {
  await open(page, "/");
  await expect(page.locator("h1")).toHaveText("The patch");
  await expect(page.getByText("example", { exact: false }).first()).toBeVisible();
  for (const words of ["93%", "99.7%", "With typical use", "With correct use every time", "about 7 in 100 people get pregnant in the first year"]) await expect(page.getByText(words, { exact: words.endsWith("%") }).first(), words).toBeInViewport();
  await expect(player(page).getByRole("heading", { name: "How the patch works" })).toBeInViewport();
  // Said once, and it can be seen.
  await expect(page.locator("#main").getByText("Draft for clinical review")).toHaveCount(1);
  await fits(page);
});

test("the list can be searched and picked from by keyboard, and Back brings the last method back", async ({ page }) => {
  await open(page, "/");
  const button = page.getByRole("button", { name: "Change method" });
  await button.focus();
  await page.keyboard.press("Enter");
  const search = page.getByRole("combobox", { name: "Search methods" });
  await expect(search).toBeFocused();
  await expect(page.getByRole("option")).toHaveCount(11);
  await expect(page.getByRole("option", { selected: true })).toHaveText("The patch");
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await search.fill("copper");
  await page.keyboard.press("Enter");
  await expect(method(page, "copper-iud")).toBeVisible();
  await expect(page.locator("h1")).toHaveText("The copper IUD");
  await expect(page.getByText("99.2%", { exact: true })).toBeVisible();
  await expect(page.getByText("With correct use every time")).toHaveCount(0);
  await expect(player(page)).toHaveAttribute("data-explainer", "copper-iud");
  expect(page.url()).toContain("method=copper-iud");
  await page.goBack();
  await expect(method(page, "patch")).toBeVisible();
  await page.goto("/?method=nonsense");
  await expect(method(page, "patch")).toBeVisible();
});

test("a method can be picked with a mouse or a finger", async ({ page, isMobile }) => {
  await open(page, "/");
  for (const [name, id] of [["The shot", "shot"], ["Tubal surgery", "permanent"]]) {
    await page.getByRole("button", { name: "Change method" }).click();
    const option = page.getByRole("option", { name });
    await option.scrollIntoViewIfNeeded();
    await (isMobile ? option.tap() : option.click());
    await expect(method(page, id)).toBeVisible();
  }
});

test("a link to one method opens it, with every kind of film", async ({ page }) => {
  await open(page, "/?method=condoms");
  await expect(page.getByText("87%", { exact: true })).toBeVisible();
  await expect(page.getByText("79%", { exact: true })).toBeVisible();
  await player(page).getByRole("button", { name: "Internal", exact: true }).click();
  await expect(player(page)).toHaveAttribute("data-explainer", "condoms.internal");
});

test("the words about correct use, and the way to the pros and cons", async ({ page }) => {
  await open(page, "/");
  await page.getByText("What does using it correctly mean?").click();
  await expect(page.getByText(/same day each week/)).toBeVisible();
  await page.getByRole("link", { name: "See pros and cons" }).click();
  await expect(page.getByRole("heading", { name: "Pros and cons of the patch" })).toBeInViewport();
});

test("with less motion, nothing moves by itself and the steps still work", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 320, height: 640 } }), page = await context.newPage();
  await localOnly(page);
  await open(page, "http://localhost:3000/");
  await fits(page);
  await control(page, "Show the steps").click();
  await expect(player(page)).not.toHaveAttribute("data-playing", "true");
  await context.close();
});
