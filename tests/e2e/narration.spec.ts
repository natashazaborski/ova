import { existsSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { clock, control, localOnly, open, player, seek } from "./helpers";

/** Real recordings in a real browser. These prove that sound plays. They cannot say how it sounds. */
const FILE = "content/drafts/audio/tracks.json";
type Track = { file: string; duration: number; cues: { step: string; start: number; end: number }[] };
const tracks: Record<string, Track> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")).tracks : {};
test.skip(!tracks.patch, "No recordings yet. Run npm run generate:audio.");

/** Every sound the page makes, so a test can look at it. */
const listen = (page: Page) => page.addInitScript(() => {
  const made: HTMLAudioElement[] = [], Real = window.Audio;
  (window as unknown as { voices: HTMLAudioElement[] }).voices = made;
  window.Audio = function (src?: string) { const a = new Real(src); made.push(a); return a; } as unknown as typeof Audio;
});
const voice = (page: Page) => page.evaluate(() => { const a = (window as unknown as { voices: HTMLAudioElement[] }).voices.filter((v) => !v.paused); return { playing: a.length, at: a[0]?.currentTime ?? null, rate: a[0]?.playbackRate ?? null, src: a[0]?.currentSrc.split("/").pop() ?? null, duration: a[0]?.duration ?? null }; });

test.beforeEach(async ({ page }) => { await localOnly(page); await listen(page); });

test("one press on Play starts the recording, and picture, captions and voice keep one time", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => r.url().includes("/draft-audio/") && asked.push(r.url()));
  await open(page, "/birth-controls/patch");
  await expect(player(page).getByRole("switch", { name: "Sound" })).toBeChecked();
  expect(asked, "nothing is fetched before Play").toEqual([]);
  await control(page, "Play").click();
  await expect.poll(async () => (await voice(page)).at ?? 0).toBeGreaterThan(1);
  const [v, c] = [await voice(page), await clock(page)];
  expect(v).toMatchObject({ playing: 1, src: tracks.patch.file });
  expect(v.duration).toBeCloseTo(tracks.patch.duration, 1);
  expect(c.duration).toBeCloseTo(tracks.patch.duration, 1);
  expect(Math.abs(c.time - v.at!)).toBeLessThan(0.4);
  // Skip to the third part: the caption, the picture and the voice all go.
  await seek(page, tracks.patch.cues[2].start + 0.2);
  await expect(player(page)).toHaveAttribute("data-step", tracks.patch.cues[2].step);
  await expect.poll(async () => (await voice(page)).at ?? 0).toBeGreaterThan(tracks.patch.cues[2].start);
  await control(page, "Pause").click();
  expect((await voice(page)).playing).toBe(0);
});

test("opening a word, or leaving the page, stops the voice with the picture", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  await control(page, "Play").click();
  await expect.poll(async () => (await voice(page)).at ?? 0).toBeGreaterThan(0.5);
  await player(page).locator("[data-caption] [data-term]").first().click();
  await expect(page.locator("[data-term-card]")).toBeVisible();
  expect((await voice(page)).playing).toBe(0);
  const { time } = await clock(page);
  await page.keyboard.press("Escape");
  await control(page, "Play").click();
  await expect.poll(async () => (await voice(page)).at ?? 0).toBeGreaterThan(time);
  await page.getByRole("link", { name: "All methods" }).first().click();
  await expect(page).toHaveURL(/birth-controls$/);
  expect((await voice(page)).playing).toBe(0);
});

test("sound can be turned off and on, and speed changes both", async ({ page }) => {
  await open(page, "/birth-controls/patch");
  await player(page).getByRole("switch", { name: "Sound" }).click();
  await control(page, "Play").click();
  await expect.poll(async () => (await clock(page)).time).toBeGreaterThan(0.5);
  expect((await voice(page)).playing).toBe(0);
  await player(page).getByRole("switch", { name: "Sound" }).click();
  await expect.poll(async () => (await voice(page)).playing).toBe(1);
  await control(page, "More options").click();
  await player(page).getByRole("button", { name: "Faster" }).click();
  await expect.poll(async () => (await voice(page)).rate).toBe(1.25);
});

test("changing the method stops the old voice, and starts nothing by itself", async ({ page }) => {
  await open(page, "/");
  await control(page, "Play").click();
  await expect.poll(async () => (await voice(page)).playing).toBe(1);
  await page.getByRole("button", { name: "Change method" }).click();
  await page.getByRole("option", { name: "The vaginal ring" }).click();
  await expect(page.locator("[data-home-method=ring]")).toBeVisible();
  expect((await voice(page)).playing).toBe(0);
  await control(page, "Play").click();
  await expect.poll(async () => (await voice(page)).src).toBe(tracks.ring?.file);
});

test("a comparison plays its own recording", async ({ page }) => {
  await open(page, "/compare?a=patch&b=ring");
  await control(page, "Play").click();
  await expect.poll(async () => (await voice(page)).at ?? 0).toBeGreaterThan(0.5);
  expect((await voice(page)).src).toBe(tracks["patch|ring"].file);
});

test("a broken file says so, offers one retry, and never uses another voice", async ({ page }) => {
  let broken = true;
  await page.route("**/draft-audio/**", (r) => (broken ? r.fulfill({ status: 404 }) : r.continue()));
  await page.addInitScript(() => { (window as unknown as { spoke: number }).spoke = 0; window.speechSynthesis.speak = () => void ((window as unknown as { spoke: number }).spoke += 1); });
  await open(page, "/birth-controls/patch");
  await control(page, "Play").click();
  await expect(player(page).getByText("The sound didn’t start.")).toBeVisible();
  await expect.poll(async () => (await clock(page)).time, "the picture carries on").toBeGreaterThan(0.5);
  broken = false;
  await player(page).getByRole("button", { name: "Try again" }).click();
  await expect.poll(async () => (await voice(page)).playing).toBe(1);
  await expect(player(page).getByText("The sound didn’t start.")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { spoke: number }).spoke)).toBe(0);
});

test("clinic mode has no sound and no sound button", async ({ page }) => {
  await page.goto("/clinical");
  await page.getByRole("button", { name: "Patch and Vaginal ring" }).click();
  await expect(page.locator(".explainer").first()).toBeVisible();
  await expect(page.getByRole("switch", { name: "Sound" })).toHaveCount(0);
});

test("every recording decodes and really plays", async ({ page }) => {
  test.setTimeout(400_000);
  await page.goto("/");
  await page.locator("h1").click();
  const bad: string[] = [];
  for (const [id, t] of Object.entries(tracks)) {
    const got = await page.evaluate(async (file) => {
      const bytes = await (await fetch(`/draft-audio/${file}`)).arrayBuffer(), context = new AudioContext();
      const sound = await context.decodeAudioData(bytes);
      let peak = 0;
      for (const x of sound.getChannelData(0)) peak = Math.max(peak, Math.abs(x));
      await context.close();
      const voice = document.createElement("audio");
      voice.muted = true;
      voice.src = `/draft-audio/${file}`;
      await voice.play();
      await new Promise((done) => setTimeout(done, 350));
      const at = voice.currentTime;
      voice.currentTime = sound.duration - 0.3;
      const ended = await Promise.race([new Promise<boolean>((done) => (voice.onended = () => done(true))), new Promise<boolean>((done) => setTimeout(() => done(false), 4000))]);
      return { duration: sound.duration, peak, at, ended };
    }, t.file).catch((e: Error) => ({ error: e.message }));
    if ("error" in got || Math.abs(got.duration - t.duration) > 0.05 || got.peak < 0.1 || got.at <= 0 || !got.ended) bad.push(`${id}: ${JSON.stringify(got)}`);
  }
  expect(bad).toEqual([]);
});
