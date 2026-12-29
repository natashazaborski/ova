import { expect, test, type Page } from "@playwright/test";
import { EXPLAINERS } from "../../src/lib/explainer/registry";

const figure = (page: Page) => page.locator(".explainer:visible");
const picture = (page: Page) => figure(page).locator("svg[data-scene]");
type Clock = { time: number; playing: boolean; seek: (t: number) => void; play: () => void; pause: () => void };
const clock = (page: Page) => page.evaluate(() => (({ time, playing }) => ({ time, playing }))((window as unknown as { ovaExplainer: Clock }).ovaExplainer));
const seek = (page: Page, t: number) => page.evaluate((v) => (window as unknown as { ovaExplainer: Clock }).ovaExplainer.seek(v), t);
const open = async (page: Page, path: string) => {
  await page.goto(path);
  await expect(picture(page)).toBeVisible();
  await figure(page).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 120));
};
const control = (page: Page, name: string) => figure(page).getByRole("button", { name, exact: true });
/** The drawing without its generated IDs, so two loads can be compared. */
const drawn = (page: Page) => picture(page).evaluate((el) => el.outerHTML.replace(/_[Rr]_\w+?_[ab]-|«\w+»[ab]-/g, "").replace(/#[^)"]*-/g, "#"));

test("every method, version and the cycle draws its own scene at the start, middle and end", async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let last = "";
  const openings = new Set<string>();
  for (const e of EXPLAINERS) {
    const path = e.methodId === "cycle" ? "/anatomy" : `/birth-controls/${e.methodId}`;
    if (path !== last) await open(page, path);
    last = path;
    if (e.variant) await figure(page).getByRole("button", { name: e.variant, exact: true }).click();
    await expect(picture(page)).toHaveAttribute("data-scene", e.sceneId);
    await seek(page, 0);
    const frames = [];
    for (const t of [0, e.duration / 2, e.duration]) {
      await seek(page, t);
      frames.push(await drawn(page));
    }
    expect(new Set(frames).size, e.id).toBe(3);
    if (e.methodId !== "mini-pill" && e.methodId !== "emergency") openings.add(frames[0]);
    // A picture description and a full written version are always there.
    expect((await picture(page).getAttribute("aria-label"))!.length).toBeGreaterThan(60);
    await expect(figure(page).locator("details li")).toHaveCount(e.steps.length);
    // 3D is offered for the two IUDs and nowhere else.
    if (e.methodId !== "cycle") await expect(page.getByRole("button", { name: "3D model" })).toHaveCount(e.methodId.endsWith("-iud") ? 1 : 0);
  }
  expect(openings.size).toBe(EXPLAINERS.filter((e) => e.methodId !== "mini-pill" && e.methodId !== "emergency").length);
  expect(errors).toEqual([]);
});

test("opens paused, plays on request, and stays paused after a manual pause", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  expect(await clock(page)).toEqual({ time: 0, playing: false });
  await figure(page).getByRole("button", { name: /Play explanation/ }).click();
  await expect.poll(async () => (await clock(page)).time).toBeGreaterThan(1);
  await control(page, "Pause").click();
  const { time } = await clock(page);
  await page.evaluate(() => window.scrollBy(0, 900));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.scrollBy(0, -900));
  await page.waitForTimeout(600);
  expect(await clock(page)).toEqual({ time, playing: false });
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
  await page.goto("/anatomy");
  await open(page, "/anatomy");
  await control(page, "Play").click();
  expect((await clock(page)).playing).toBe(true);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect.poll(async () => (await clock(page)).playing).toBe(false);
});

test("loops through an empty board, and stops at the end when looping is off", async ({ page }) => {
  await open(page, "/birth-controls/implant");
  await seek(page, 17);
  await control(page, "Play").click();
  // One picture leaves before the other arrives, so there is only ever one.
  await expect.poll(async () => Number(await picture(page).locator(":scope > g").getAttribute("opacity")), { intervals: [30] }).toBeGreaterThan(0);
  await expect(picture(page).locator(":scope > g")).toHaveCount(1);
  await expect.poll(async () => (await clock(page)).time).toBeLessThan(3);
  await control(page, "Loop").click();
  await seek(page, 17);
  await expect.poll(async () => (await clock(page)).playing).toBe(false);
  expect((await clock(page)).time).toBeCloseTo(17.4, 1);
  await control(page, "Replay").click();
  await expect.poll(async () => (await clock(page)).time).toBeLessThan(3);
});

test("the same moment always gives the same picture", async ({ page }) => {
  await open(page, "/birth-controls/copper-iud");
  await seek(page, 7.3);
  const first = await drawn(page);
  await seek(page, 1);
  await seek(page, 13);
  await seek(page, 7.3);
  expect(await drawn(page)).toBe(first);
});

test("steps and the scrubber work by keyboard", async ({ page }) => {
  await open(page, "/birth-controls/ring");
  await control(page, "Next step").focus();
  await page.keyboard.press("Enter");
  await expect(figure(page)).toHaveAttribute("data-step", "brain");
  const slider = page.getByRole("slider", { name: "Position in the explanation" });
  await slider.focus();
  await expect(slider).toHaveAttribute("aria-valuetext", "Step 2 of 3: Signals held back");
  const { time } = await clock(page);
  await page.keyboard.press("ArrowRight");
  expect((await clock(page)).time).toBeGreaterThan(time);
  await page.keyboard.press("End");
  await expect(figure(page)).toHaveAttribute("data-step", "ovary");
  await expect(control(page, "Next step")).toBeDisabled();
});

test("reduced motion opens as steps", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/birth-controls/combined-pill");
  await figure(page).getByRole("button", { name: "Show the steps" }).click();
  expect((await clock(page)).playing).toBe(false);
  await control(page, "Next step").click();
  await expect(figure(page)).toHaveAttribute("data-step", "brain");
  expect((await clock(page)).playing).toBe(false);
});

test("versions swap at the same idea, paused", async ({ page }) => {
  await open(page, "/birth-controls/emergency");
  await control(page, "Next step").click();
  await control(page, "Play").click();
  await figure(page).getByRole("button", { name: "Ulipristal", exact: true }).click();
  await expect(figure(page)).toHaveAttribute("data-explainer", "emergency.ulipristal");
  await expect(figure(page)).toHaveAttribute("data-step", "delay");
  expect((await clock(page)).playing).toBe(false);
  await figure(page).getByRole("button", { name: "Copper IUD", exact: true }).click();
  await expect(figure(page)).toHaveAttribute("data-step", "sperm");
});

test("patch and ring compare at the same idea, one figure at a time, and survive a guide visit", async ({ page }) => {
  await page.goto("/compare?a=patch&b=ring");
  await expect(picture(page)).toHaveCount(1);
  await page.locator('[data-row="mechanism"]').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 110));
  await page.getByRole("button", { name: "Delivery" }).click();
  await expect(picture(page)).toHaveAttribute("data-scene", "patch-skin-route");
  const playing = page.getByRole("group", { name: "Method playing" });
  await playing.getByRole("button", { name: "Vaginal ring" }).click();
  await expect(picture(page)).toHaveAttribute("data-scene", "ring-wall-route");
  await expect(figure(page)).toHaveAttribute("data-step", "wall");
  await expect(page.locator('[data-mechanism="ring"]')).toHaveAttribute("data-lit", "true");
  await page.getByRole("button", { name: "Effect", exact: true }).click();
  await playing.getByRole("button", { name: "Patch" }).click();
  await expect(figure(page)).toHaveAttribute("data-step", "ovary");
  await expect(page).toHaveURL(/who=patch&how=effect/);

  await page.locator('[data-row="mechanism"]').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 110));
  const scroll = await page.evaluate(() => scrollY);
  await page.getByRole("link", { name: "Patch guide" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Patch" })).toBeVisible();
  await page.getByRole("link", { name: "Back to comparison" }).click();
  await expect(figure(page)).toHaveAttribute("data-step", "ovary");
  await expect.poll(() => page.evaluate((y) => Math.abs(scrollY - y), scroll)).toBeLessThan(6);
});

test("an IUD hands over from animation to the matching 3D part, and back", async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, "/birth-controls/hormonal-iud");
  await seek(page, 9.5);
  await control(page, "Play").click();
  await page.getByRole("button", { name: "3D model" }).click();
  const viewer = page.locator(".viewer:visible");
  await expect(viewer).toHaveAttribute("data-target", "lining");
  // The drawing stays until the model is really on screen.
  await expect(viewer.locator(".stage")).toBeVisible();
  await expect(viewer).toHaveAttribute("data-status", "ready", { timeout: 45_000 });
  await expect(page.locator("canvas")).toHaveCount(1);
  await expect(viewer.locator('[data-label="lining"]')).toBeVisible();
  await page.getByRole("button", { name: "Animation", exact: true }).click();
  await expect(figure(page)).toHaveAttribute("data-step", "lining");
  const now = await clock(page);
  expect(now.playing).toBe(false);
  expect(now.time).toBeGreaterThanOrEqual(9.5);
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("the cycle has four stops, named hormone changes and no dates", async ({ page }) => {
  await open(page, "/anatomy");
  for (const [name, id] of [["Period", "period"], ["Getting an egg ready", "ready"], ["Ovulation", "ovulation"], ["Waiting", "waiting"]]) {
    await figure(page).getByRole("listitem").getByRole("button", { name, exact: true }).click();
    await expect(figure(page)).toHaveAttribute("data-step", id);
  }
  await figure(page).getByRole("button", { name: "Ovulation", exact: true }).click();
  const { time } = await clock(page);
  await control(page, "Go deeper").click();
  const panel = page.getByRole("region", { name: "More about this step" });
  await expect(panel.locator("dl")).toContainText("Surges");
  await panel.getByRole("button", { name: "LH", exact: true }).click();
  await expect(panel.getByRole("note")).toBeVisible();
  await panel.getByRole("button", { name: "Back to the animation" }).click();
  expect((await clock(page)).time).toBe(time);
  await expect(page.locator("#cycle input:not([type=range])")).toHaveCount(0);
});

test("a caption's source can be found in the guide", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  await control(page, "Go deeper").click();
  await page.getByRole("region", { name: "More about this step" }).getByRole("button", { name: "Find it in the text" }).click();
  await expect(page.locator(".passage", { hasText: "through the skin straight into the blood" })).toBeInViewport();
});

test("controls are finger-sized and nothing overflows on a small phone or at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ["/birth-controls/hormonal-iud", "/birth-controls/emergency", "/compare?a=mini-pill&b=condoms", "/anatomy"]) {
    await open(page, path);
    for (const large of [false, true]) {
      if (large) await page.addStyleTag({ content: "html{font-size:200%!important}" });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} ${large}`).toBeLessThanOrEqual(0);
    }
    for (const button of await figure(page).getByRole("button").all()) {
      const box = await button.boundingBox();
      if (box) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.9);
    }
  }
});

test("a stalled drawing says so, keeps the words, and still appears when it arrives", async ({ page }) => {
  const held: (() => void)[] = [];
  let hold = true;
  await page.route(/scenes_routes|explainer_scenes/, async (route) => {
    if (hold) await new Promise<void>((go) => held.push(go));
    await route.continue();
  });
  await page.goto("/birth-controls/condoms");
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await expect(figure(page).getByRole("alert")).toContainText("didn’t load", { timeout: 12_000 });
  await expect(figure(page).getByRole("button", { name: "Try again" })).toBeVisible();
  hold = false;
  held.forEach((go) => go());
  await expect(picture(page)).toBeVisible();
});

/** A pretend voice on the device. Each line takes `ms`, and nothing is heard. */
const giveVoice = (page: Page, ms = 700) =>
  page.addInitScript((wait) => {
    const said: string[] = [], listeners = {};
    let timers: ReturnType<typeof setTimeout>[] = [];
    Object.assign(window, { said, SpeechSynthesisUtterance: class { constructor(public text: string) {} } });
    const voices = [{ lang: "en-CA", localService: true, default: true, voiceURI: "test", name: "Test" }];
    const synth = { getVoices: () => voices, addEventListener: () => {}, removeEventListener: () => {}, resume: () => {}, listeners,
      cancel: () => (timers.forEach(clearTimeout), (timers = []), void said.push("(quiet)")),
      speak: (u: { text: string; onstart?: () => void; onend?: () => void }) => (said.push(u.text), timers.push(setTimeout(() => u.onstart?.(), 20), setTimeout(() => u.onend?.(), wait))) };
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  }, ms);
const said = (page: Page) => page.evaluate(() => (window as unknown as { said: string[] }).said);
const caption = (page: Page) => figure(page).locator("p[aria-live]").textContent();

test("sound is off until asked, then reads the caption on screen, and stops with the picture", async ({ page }) => {
  await giveVoice(page, 5000);
  await open(page, "/birth-controls/patch");
  await figure(page).getByRole("button", { name: /Play explanation/ }).click();
  await page.waitForTimeout(500);
  expect(await said(page)).toEqual([]);
  await control(page, "Replay").click();
  await figure(page).getByRole("switch", { name: "Sound" }).click();
  expect(await said(page)).toEqual([await caption(page)]);
  await expect(figure(page)).toHaveAttribute("data-step", "brain", { timeout: 12_000 });
  // The guide's own words, one sentence at a time.
  await expect.poll(async () => (await said(page)).slice(1).join(" ")).toBe(await caption(page));
  await control(page, "Pause").click();
  expect((await said(page)).at(-1)).toBe("(quiet)");
  // It stays on for the next guide, without starting by itself.
  await page.getByRole("link", { name: "Birth controls" }).first().click();
  await page.getByRole("link", { name: "Vaginal ring", exact: true }).click();
  await expect(figure(page).getByRole("switch", { name: "Sound" })).toHaveAttribute("aria-checked", "true");
  const before = (await said(page)).length;
  await control(page, "Play").click();
  await expect.poll(async () => (await said(page)).length).toBeGreaterThan(before);
});

test("the picture waits for a slow voice, and one button starts both", async ({ page }) => {
  await giveVoice(page, 60_000);
  await open(page, "/birth-controls/implant");
  await control(page, "Play with sound").click();
  await seek(page, 5.3);
  await page.waitForTimeout(1500);
  const { time, playing } = await clock(page);
  expect(playing).toBe(true);
  expect(time).toBeCloseTo(5.59, 1);
  await expect(figure(page)).toHaveAttribute("data-step", "arm");
  await figure(page).getByRole("switch", { name: "Sound" }).click();
  await expect(figure(page)).toHaveAttribute("data-step", "brain");
});

test("clinic mode has no sound control", async ({ page }) => {
  await giveVoice(page);
  await page.goto("/clinical");
  await page.getByRole("button", { name: "Patch and Vaginal ring" }).click();
  await expect(picture(page)).toBeVisible();
  await expect(page.getByRole("switch")).toHaveCount(0);
  await expect(control(page, "Play with sound")).toHaveCount(0);
});
