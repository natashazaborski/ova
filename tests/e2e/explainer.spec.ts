import { existsSync, readFileSync, renameSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { EXPLAINERS } from "../../src/lib/explainer/registry";
import { clock, control, fits, more, open, open3d, part, picture, player, seek } from "./helpers";

/** The drawing without its generated IDs, so two loads can be compared. */
const drawn = (page: Page) => picture(page).evaluate((el) => el.outerHTML.replace(/_[Rr]_\w+?_[ab]-|«\w+»[ab]-/g, "").replace(/#[^)"]*-/g, "#"));
const caption = (page: Page) => player(page).locator("[data-caption]").innerText();

test("every method, version and the cycle draws its own scene at the start, middle and end", async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let last = "";
  for (const e of EXPLAINERS) {
    const path = e.methodId === "cycle" ? "/anatomy" : `/birth-controls/${e.methodId}`;
    if (path !== last) await open(page, path);
    last = path;
    if (e.level === "science") await page.getByRole("button", { name: /^See the science/ }).click();
    if (e.variant) await player(page).getByRole("button", { name: e.variant, exact: true }).click();
    await expect(picture(page)).toHaveAttribute("data-scene", e.sceneId);
    const { duration } = await clock(page), frames = [];
    for (const t of [0, duration / 2, duration]) {
      await seek(page, t);
      frames.push(await drawn(page));
    }
    expect(new Set(frames).size, e.id).toBe(3);
    // A picture description and a full written version are always there.
    expect((await picture(page).getAttribute("aria-label"))!.length).toBeGreaterThan(60);
    await more(page);
    await expect(player(page).getByRole("list", { name: "Parts" }).getByRole("listitem")).toHaveCount(e.steps.length);
    // 3D is offered for the two IUDs and nowhere else.
    await expect(page.getByRole("button", { name: "See the 3D model" })).toHaveCount(e.methodId.endsWith("-iud") ? 1 : 0);
  }
  expect(errors).toEqual([]);
});

test("no picture shows a face, and no signal leaves one", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  await part(page, "In your blood");
  await expect(player(page).locator(".scene-label", { hasText: "Pituitary gland" })).toBeVisible();
  // The simple version leaves LH out altogether, so nothing contradicts "a reduced signal".
  await expect(player(page).locator(".scene-label", { hasText: "LH" })).toHaveCount(0);
  await page.getByRole("button", { name: /^See the science/ }).click();
  await expect(player(page)).toHaveAttribute("data-explainer", "patch.science");
  await part(page, "Without the patch");
  await expect(player(page).locator(".scene-label", { hasText: "Example: without the patch" })).toBeVisible();
  await part(page, "With the patch");
  await expect(player(page).locator(".scene-label", { hasText: "Only a little LH" })).toBeVisible();
  await expect(player(page).locator(".scene-label", { hasText: "Example: with the patch" })).toBeVisible();
  await page.getByRole("button", { name: /^Hide the science/ }).click();
  await expect(player(page)).toHaveAttribute("data-explainer", "patch");
});

test("opens paused, plays on request, and stays paused after a manual pause", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  expect(await clock(page)).toMatchObject({ time: 0, playing: false });
  // The picture itself starts it, as well as the button.
  await player(page).locator(".play-cover").click();
  await expect.poll(async () => (await clock(page)).time).toBeGreaterThan(1);
  await control(page, "Pause").click();
  const { time } = await clock(page);
  await page.evaluate(() => window.scrollBy(0, 1500));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  expect(await clock(page)).toMatchObject({ time, playing: false });
  await control(page, "Play").click();
  await expect.poll(async () => (await clock(page)).time).toBeGreaterThan(time);
});

test("pauses off screen and when the tab is hidden", async ({ page }) => {
  await open(page, "/birth-controls/shot");
  await control(page, "Play").click();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect((await clock(page)).playing).toBe(false);
  await open(page, "/birth-controls/ring");
  await control(page, "Play").click();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect.poll(async () => (await clock(page)).playing).toBe(false);
});

test("tells the story once, and repeats through an empty board only when asked", async ({ page }) => {
  await open(page, "/birth-controls/implant");
  const { duration } = await clock(page);
  await seek(page, duration - 0.4);
  await control(page, "Play").click();
  await expect.poll(async () => (await clock(page)).playing).toBe(false);
  expect((await clock(page)).time).toBeCloseTo(duration, 1);
  await more(page);
  await control(page, "Repeat").click();
  await seek(page, duration - 0.4);
  await control(page, "Play").click();
  // One picture leaves before the other arrives, so there is only ever one.
  await expect.poll(async () => Number(await picture(page).locator(":scope > g").getAttribute("opacity")), { intervals: [30] }).toBeGreaterThan(0);
  await expect(picture(page).locator(":scope > g")).toHaveCount(1);
  await expect.poll(async () => (await clock(page)).time, { timeout: 15_000 }).toBeLessThan(3);
  await control(page, "Stop repeating").click();
  await seek(page, 10);
  await control(page, "Start again").click();
  await expect.poll(async () => (await clock(page)).time).toBeLessThan(3);
});

test("the same moment always gives the same picture", async ({ page }) => {
  await open(page, "/birth-controls/copper-iud");
  await seek(page, 7.3);
  const first = await drawn(page);
  await seek(page, 1);
  await seek(page, 19);
  await seek(page, 7.3);
  expect(await drawn(page)).toBe(first);
});

test("opening More options does not move the controls", async ({ page }) => {
  for (const path of ["/birth-controls/patch", "/birth-controls/emergency", "/compare?a=patch&b=ring"]) {
    await open(page, path);
    const top = async () => (await control(page, "Play").boundingBox())!.y + (await page.evaluate(() => scrollY));
    const before = await top();
    await more(page);
    expect(Math.abs((await top()) - before), path).toBeLessThan(2);
  }
});

test("parts, speed and the scrubber work by keyboard, and the words follow", async ({ page }) => {
  await open(page, "/birth-controls/ring");
  const opening = await caption(page);
  const slider = page.getByRole("slider", { name: "Position in the explanation" });
  await slider.focus();
  await expect(slider).toHaveAttribute("aria-valuetext", "Part 1 of 4: Through the wall");
  await page.keyboard.press("End");
  await expect(player(page)).toHaveAttribute("data-step", "outcome");
  expect(await caption(page)).not.toBe(opening);
  await control(page, "More options").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(player(page)).toHaveAttribute("data-step", "messenger");
  await control(page, "Slower").click();
  expect((await clock(page)).rate).toBe(0.75);
});

test("reduced motion walks through still pictures", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/birth-controls/combined-pill");
  await control(page, "Show the steps").click();
  await expect(player(page)).toHaveAttribute("data-step", "gut");
  for (const step of ["messenger", "ovary", "outcome"]) {
    await control(page, "Next step").click();
    await expect(player(page)).toHaveAttribute("data-step", step);
  }
  await control(page, "Show the steps").click();
  await expect(player(page)).toHaveAttribute("data-step", "gut");
  expect((await clock(page)).playing).toBe(false);
});

test("versions swap at the same idea, paused", async ({ page }) => {
  await open(page, "/birth-controls/emergency");
  await part(page, "The egg waits");
  await control(page, "Play").click();
  await player(page).getByRole("button", { name: "Ulipristal", exact: true }).click();
  await expect(player(page)).toHaveAttribute("data-explainer", "emergency.ulipristal");
  await expect(player(page)).toHaveAttribute("data-step", "delay");
  expect((await clock(page)).playing).toBe(false);
  await player(page).getByRole("button", { name: "Copper IUD", exact: true }).click();
  await expect(player(page)).toHaveAttribute("data-step", "sperm");
});

test("an IUD hands over from animation to the matching 3D part, and back", async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, "/birth-controls/hormonal-iud");
  await part(page, "A thinner lining");
  await open3d(page);
  const viewer = page.locator(".viewer:visible");
  await expect(viewer).toHaveAttribute("data-target", "lining");
  // The drawing stays until the model is really on screen.
  await expect(viewer.locator(".stage")).toBeVisible();
  await expect(viewer).toHaveAttribute("data-status", "ready", { timeout: 45_000 });
  await expect(page.locator("canvas")).toHaveCount(1);
  await page.getByRole("button", { name: "Back to the animation" }).click();
  await expect(player(page)).toHaveAttribute("data-step", "lining");
  expect((await clock(page)).playing).toBe(false);
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("the cycle names its hormone changes in the transcript, and asks for no dates", async ({ page }) => {
  await open(page, "/anatomy");
  for (const [name, id] of [["An egg gets ready", "ready"], ["The egg comes out", "ovulation"], ["Waiting", "waiting"]]) {
    await part(page, name);
    await expect(player(page)).toHaveAttribute("data-step", id);
  }
  await control(page, "Read the transcript").click();
  await expect(player(page).locator("[data-transcript]")).toContainText("Surges");
  await expect(page.locator("#cycle input:not([type=range])")).toHaveCount(0);
});

test("the transcript leads to the full guide's own sentence, opening the science", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  await more(page);
  await control(page, "Read the transcript").click();
  await player(page).getByRole("button", { name: "Find it" }).first().click();
  await expect(page.locator(".passage", { hasText: "through the skin straight into the blood" })).toBeInViewport();
});

test("play is in the first screen, at both sizes, for every method and the home page", async ({ page, isMobile }) => {
  test.setTimeout(180_000);
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1366, height: 768 });
  for (const path of ["/", ...new Set(EXPLAINERS.filter((e) => e.methodId !== "cycle").map((e) => `/birth-controls/${e.methodId}`)), "/compare?a=combined-pill&b=copper-iud"]) {
    await open(page, path);
    const disc = (await player(page).locator(".play-disc").boundingBox())!, view = page.viewportSize()!;
    expect(disc.y, path).toBeGreaterThan(60);
    expect(disc.y + disc.height, path).toBeLessThan(view.height);
    const board = (await picture(page).boundingBox())!;
    if (!isMobile) await expect(control(page, "Play"), path).toBeInViewport({ ratio: 0.95 });
    expect(board.y + board.height, path).toBeLessThanOrEqual(view.height);
    await expect(page.getByText(/Draft for clinical review/).first()).toBeInViewport();
  }
});

test("a long page has no empty column, no second scrollbar, and a picture from the first paint", async ({ browser }) => {
  const plain = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1366, height: 768 } });
  const first = await plain.newPage();
  await first.goto("http://localhost:3000/birth-controls/patch");
  // Words, caption and the player's frame are in the page before any script runs.
  await expect(first.locator(".explainer [data-caption]")).toContainText("This little sticker is the patch");
  await plain.close();
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  await open(page, "/birth-controls/patch");
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight * 0.6));
  const found = await page.evaluate(() => {
    const player = document.querySelector(".explainer")!.getBoundingClientRect(), title = document.querySelector("h1")!.getBoundingClientRect();
    return { gap: Math.abs(player.top - title.top), scrollers: [...document.querySelectorAll("main *")].filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.clientHeight > 200).length };
  });
  expect(found.gap).toBeLessThan(40);
  expect(found.scrollers).toBe(0);
  await context.close();
});

test("controls are finger-sized and nothing overflows on a small phone or at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ["/birth-controls/hormonal-iud", "/birth-controls/emergency", "/compare?a=mini-pill&b=condoms", "/anatomy", "/"]) {
    await open(page, path);
    await more(page);
    await fits(page, path);
    for (const button of await player(page).getByRole("button").all()) {
      // Marked words sit in a line of text, so they are as tall as the line.
      if ((await button.getAttribute("data-term")) !== null) continue;
      const box = await button.boundingBox();
      if (box) expect(Math.min(box.width, box.height), await button.innerText()).toBeGreaterThanOrEqual(43.9);
    }
    await page.addStyleTag({ content: "html{font-size:200%!important}" });
    await fits(page, `${path} at 200%`);
  }
});

test("a stalled drawing says so, keeps the words, and still appears when it arrives", async ({ page }) => {
  const waiting: (() => void)[] = [];
  let hold = true;
  await page.route(/scenes_routes|explainer_scenes/, async (route) => {
    if (hold) await new Promise<void>((go) => waiting.push(go));
    await route.continue();
  });
  await page.goto("/birth-controls/condoms");
  await expect.poll(() => waiting.length).toBeGreaterThan(0);
  await expect(player(page).getByRole("alert")).toContainText("didn’t load", { timeout: 12_000 });
  await expect(player(page).locator("[data-caption]")).toContainText("condom");
  await expect(player(page).getByRole("button", { name: "Try again" })).toBeVisible();
  hold = false;
  waiting.forEach((go) => go());
  await expect(picture(page)).toBeVisible();
});

/** Puts one film's recording aside for a moment, as if it had never been made. Real recordings are played in narration.spec.ts. */
const AUDIO = "content/drafts/audio";
const PATCH = existsSync(`${AUDIO}/tracks.json`) ? (JSON.parse(readFileSync(`${AUDIO}/tracks.json`, "utf8")).tracks.patch?.file as string | undefined) : undefined;
const putBack = () => void (PATCH && existsSync(`${AUDIO}/${PATCH}.aside`) && renameSync(`${AUDIO}/${PATCH}.aside`, `${AUDIO}/${PATCH}`));
test.afterEach(putBack);

test("without a recording there is no dead button, no sound, and never the device's voice", async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { spoken: 0 });
    window.speechSynthesis.speak = () => void ((window as unknown as { spoken: number }).spoken += 1);
  });
  if (PATCH) renameSync(`${AUDIO}/${PATCH}`, `${AUDIO}/${PATCH}.aside`);
  await open(page, "/birth-controls/patch");
  await expect(player(page).getByRole("switch", { name: "Sound" })).toHaveCount(0);
  await expect(player(page).locator("[data-caption]")).toContainText("This little sticker is the patch.");
  await control(page, "Play").click();
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { spoken: number }).spoken)).toBe(0);
  await expect(page.locator("audio")).toHaveCount(0);
});

test("clinic mode has no sound control", async ({ page }) => {
  await page.goto("/clinical");
  await page.getByRole("button", { name: "Patch and Vaginal ring" }).click();
  await expect(picture(page)).toBeVisible();
  await expect(page.getByRole("switch")).toHaveCount(0);
});
