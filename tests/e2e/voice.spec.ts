import { expect, test, type Page } from "@playwright/test";

/**
 * A made-up microphone and a made-up transcription service. No real sound is
 * recorded and nothing leaves this machine.
 */
type Fake = { opened: number; live: number; sent: string[]; spoken: string[]; cancelled: number };
declare global {
  interface Window { fake: Fake; answerMic: ((how: "allow" | "deny") => void) | null; micMode: "auto" | "wait"; quiet: boolean }
}
let words: string[] = [];
let uploads = 0, questions = 0;
test.beforeEach(async ({ page }) => {
  words = [];
  uploads = questions = 0;
  await page.addInitScript(() => {
    window.fake = { opened: 0, live: 0, sent: [], spoken: [], cancelled: 0 };
    window.micMode = "auto";
    window.answerMic = null;
    window.quiet = false;
    const stream = () => {
      window.fake.live++;
      const track = { on: true, stop() { if (this.on) window.fake.live--; this.on = false; }, addEventListener() {} };
      return { getTracks: () => [track] } as unknown as MediaStream;
    };
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: () => {
      window.fake.opened++;
      if (window.micMode === "auto") return Promise.resolve(stream());
      return new Promise((ok, no) => (window.answerMic = (how) => (how === "allow" ? ok(stream()) : no(new DOMException("no", "NotAllowedError")))));
    } } });
    class Recorder {
      state = "inactive";
      mimeType = "audio/webm;codecs=opus";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      static isTypeSupported = (t: string) => t.startsWith("audio/webm");
      start() { this.state = "recording"; }
      stop() {
        this.state = "inactive";
        setTimeout(() => {
          const bytes = new Uint8Array(800).fill(9);
          bytes.set([0x1a, 0x45, 0xdf, 0xa3]);
          this.ondataavailable?.({ data: new Blob([bytes], { type: this.mimeType }) });
          this.onstop?.();
        });
      }
    }
    class Sound {
      createAnalyser = () => ({ fftSize: 0, getFloatTimeDomainData: (a: Float32Array) => a.fill(window.quiet ? 0 : 0.06) });
      createMediaStreamSource = () => ({ connect() {} });
      close = () => Promise.resolve();
    }
    Object.assign(window, { MediaRecorder: Recorder, AudioContext: Sound, SpeechSynthesisUtterance: class { constructor(public text: string) {} } });
    Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { getVoices: () => [{ lang: "en-CA", localService: true, default: true, voiceURI: "x", name: "x" }], addEventListener() {}, removeEventListener() {}, speak: (u: { text: string }) => window.fake.spoken.push(u.text), cancel: () => window.fake.cancelled++ } });
  });
  await page.route("**/api/ask", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: { stage: "draft", groq: false, voice: "groq", emergency: null } });
    questions++;
    return r.continue();
  });
  await page.route("**/api/transcribe", (r) => {
    uploads++;
    const next = words.shift();
    return next === undefined ? r.fulfill({ status: 422, json: { error: "no-speech" } }) : r.fulfill({ json: { text: next, unsure: false } });
  });
});

const panel = (page: Page) => page.locator("[data-ask-panel]");
const answer = (page: Page) => page.locator("[data-ask-answer]");
const box = (page: Page) => page.getByRole("textbox", { name: "Your question" });
const notice = (page: Page) => page.locator("[data-ask-notice]");
const player = (page: Page) => page.locator(".explainer:visible");
const button = (page: Page, name: string | RegExp) => panel(page).getByRole("button", { name, exact: typeof name === "string" });
const viewer = (page: Page) => page.locator(".viewer:visible");
type View = { ovaViewer: { inspect: () => { pose: number[] } } };
const pose = (page: Page) => page.evaluate(() => (window as unknown as View).ovaViewer.inspect().pose);
async function speak(page: Page, text: string) {
  words.push(text);
  await panel(page).getByRole("button", { name: /Ask by voice|Record again/ }).click();
  const agree = button(page, "Use microphone");
  await expect(agree.or(button(page, "Stop and transcribe"))).toBeVisible();
  if (await agree.isVisible()) await agree.click();
  await expect(panel(page).getByText("Recording", { exact: true }).last()).toBeVisible();
  await page.waitForTimeout(350);
  await button(page, "Stop and transcribe").click();
  await expect(box(page)).toHaveValue(text);
}
async function openPatchAndRing(page: Page) {
  await page.goto("/compare?a=patch&b=ring");
  await expect(player(page).locator("svg[data-scene]")).toBeVisible();
  await page.locator('[data-row="mechanism"]').getByRole("group", { name: "Method playing" }).getByRole("button", { name: "Patch" }).click();
  await page.getByRole("button", { name: "Ask about how they work" }).click();
}
async function openCopper3d(page: Page) {
  await page.goto("/birth-controls/copper-iud");
  await page.getByRole("button", { name: "3D model" }).click();
  await expect(viewer(page)).toHaveAttribute("data-status", "ready", { timeout: 60_000 });
  await page.getByRole("button", { name: "Ask about How it works" }).click();
}

test("speak, check, ask, follow up, and hear the answer only on request", async ({ page }) => {
  await openPatchAndRing(page);
  expect(await page.evaluate(() => window.fake.opened)).toBe(0);
  await speak(page, "Show me how the patch gets into my body.");
  // Speaking alone asks nothing and moves nothing.
  expect(questions).toBe(0);
  expect(await page.evaluate(() => window.fake.live)).toBe(0);
  await expect(player(page)).toHaveAttribute("data-step", "skin");
  await button(page, "Ask").click();
  await expect(answer(page)).toContainText("through the skin straight into the blood");
  await expect(player(page)).toHaveAttribute("data-step", "skin");
  await expect(answer(page).getByRole("link", { name: /^Source/ })).toBeVisible();

  expect(await page.evaluate(() => window.fake.spoken)).toEqual([]);
  await button(page, "Read aloud").click();
  const said = await page.evaluate(() => window.fake.spoken.join(" "));
  expect(said).toContain("Hormones move through the skin");
  expect(said).toContain("not clinically reviewed");
  expect(said).not.toMatch(/Source|Show me how/);
  // Opening the microphone silences it first.
  await speak(page, "What about the ring?");
  expect(await page.evaluate(() => window.fake.cancelled)).toBeGreaterThan(0);
  await button(page, "Ask").click();
  await expect(player(page)).toHaveAttribute("data-explainer", "ring");
  await expect(player(page)).toHaveAttribute("data-step", "wall");
  expect(page.url()).toContain("a=patch&b=ring");
  await speak(page, "Go back one step.");
  await button(page, "Ask").click();
  await expect(notice(page)).toContainText("is the first step");
  await speak(page, "Next step");
  await button(page, "Next step").click();
  await expect(player(page)).toHaveAttribute("data-step", "brain");
  await button(page, "Undo").first().click();
  await expect(player(page)).toHaveAttribute("data-step", "wall");
  expect(uploads).toBe(4);
});

test("find the copper, zoom in once agreed, then undo", async ({ page }) => {
  await openCopper3d(page);
  await speak(page, "Where’s the copper?");
  await button(page, "Ask").click();
  await expect(viewer(page)).toHaveAttribute("data-target", "coil");
  await expect(page.locator('[data-label="coil"]:visible')).toBeVisible();
  const before = await pose(page);
  await speak(page, "Zoom in on that.");
  expect(await pose(page)).toEqual(before);
  await button(page, "Focus copper wire").click();
  await expect(notice(page)).toContainText("Copper wire, closer up.");
  await expect.poll(() => pose(page)).not.toEqual(before);
  await page.waitForTimeout(1500);
  const near = await pose(page);
  const far = (p: number[]) => Math.hypot(p[0] - p[3], p[1] - p[4], p[2] - p[5]);
  expect(far(near)).toBeLessThan(far(before) * 0.8);
  // Close, but the frame it is wound on is still in the picture.
  expect(far(near)).toBeGreaterThan(6);
  await notice(page).getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => pose(page)).toEqual(before);
  await expect(viewer(page)).toHaveAttribute("data-target", "coil");
});

test("the same commands work when typed", async ({ page }) => {
  await openCopper3d(page);
  await box(page).fill("zoom in on the threads");
  await expect(button(page, "Focus threads")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(viewer(page)).toHaveAttribute("data-target", "threads");
  await box(page).fill("turn it around");
  await expect(button(page, "See it from the back")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect.poll(async () => { const p = await pose(page); return p[2] - p[5]; }).toBeLessThan(0);
  await box(page).fill("zoom in on the ovary duct");
  await page.keyboard.press("Enter");
  await expect(notice(page)).toContainText("no part called");
  await box(page).fill("reset the view");
  await page.keyboard.press("Enter");
  await expect.poll(async () => { const p = await pose(page); return p[2] - p[5]; }).toBeGreaterThan(5);
  expect(questions).toBe(0);
});

test("a misheard method is corrected before anything is asked", async ({ page }) => {
  await page.goto("/birth-controls/patch");
  await page.getByRole("button", { name: "Ask about How it works" }).click();
  await speak(page, "Does the ring stop ovulation?");
  await box(page).fill("Does the shot stop ovulation?");
  await button(page, "Ask").click();
  await expect(answer(page).getByRole("link", { name: /^Source: Depo/ })).toBeVisible();
  expect(questions).toBe(1);
});

test("never overwrites typed words without asking", async ({ page }) => {
  await page.goto("/birth-controls/patch");
  await page.getByRole("button", { name: "Ask about How it works" }).click();
  await box(page).fill("My own words");
  words.push("Does it stop ovulation?");
  await button(page, "Ask by voice").click();
  await button(page, "Use microphone").click();
  await page.waitForTimeout(350);
  await button(page, "Stop and transcribe").click();
  await expect(panel(page).getByRole("group", { name: "What Ova heard" })).toContainText("Does it stop ovulation?");
  await expect(box(page)).toHaveValue("My own words");
  await button(page, "Keep mine").click();
  await expect(box(page)).toHaveValue("My own words");
});

test("asks again if the method changed while speaking", async ({ page }) => {
  await openPatchAndRing(page);
  words.push("How does it work?");
  await button(page, "Ask by voice").click();
  await button(page, "Use microphone").click();
  await page.locator('[data-row="mechanism"]').getByRole("group", { name: "Method playing" }).getByRole("button", { name: "Vaginal ring" }).evaluate((el: HTMLElement) => el.click());
  await page.waitForTimeout(300);
  await button(page, "Stop and transcribe").click();
  await expect(panel(page).getByRole("alert")).toContainText("Which did you mean?");
  await expect(panel(page).locator("button[type=submit]")).toBeDisabled();
  await button(page, "Patch").click();
  await button(page, "Ask").click();
  await expect(player(page)).toHaveAttribute("data-explainer", "patch");
});

test("denied, late, silent, discarded and limited recordings all end safely", async ({ page }) => {
  await page.goto("/birth-controls/ring");
  await page.getByRole("button", { name: "Ask about How it works" }).click();
  await page.evaluate(() => (window.micMode = "wait"));
  await button(page, "Ask by voice").click();
  expect(await page.evaluate(() => window.fake.opened)).toBe(0);
  await button(page, "Use microphone").click();
  await page.evaluate(() => window.answerMic!("deny"));
  await expect(panel(page).getByRole("alert")).toContainText("microphone is blocked");
  await button(page, "Try again").click();
  await button(page, "Cancel").click();
  await page.evaluate(() => window.answerMic!("allow"));
  await expect.poll(() => page.evaluate(() => window.fake.live)).toBe(0);
  await expect(box(page)).toBeVisible();

  await page.evaluate(() => ((window.micMode = "auto"), (window.quiet = true)));
  await button(page, "Ask by voice").click();
  await page.waitForTimeout(400);
  await button(page, "Stop and transcribe").click();
  await expect(panel(page).getByText("couldn’t hear anything")).toBeVisible();
  await button(page, "Discard").click();
  await button(page, "Ask by voice").click();
  await expect(panel(page).getByText("Recording", { exact: true }).last()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toBeVisible();
  expect(await page.evaluate(() => window.fake.live)).toBe(0);
  expect(uploads).toBe(0);
  // Typing never stopped working.
  await box(page).fill("How does it work?");
  await page.keyboard.press("Enter");
  await expect(answer(page)).toContainText("no egg is released");
});

test("ten rounds of recording and closing leave nothing open", async ({ page }) => {
  await page.goto("/birth-controls/patch");
  for (let i = 0; i < 10; i++) {
    await page.getByRole("button", { name: "Ask about How it works" }).click();
    await button(page, "Ask by voice").click();
    if (i === 0) await button(page, "Use microphone").click();
    await expect(button(page, "Stop and transcribe")).toBeVisible();
    await page.getByRole("button", { name: "Close Ask Ova" }).click();
    await expect(panel(page)).toHaveCount(0);
  }
  expect(await page.evaluate(() => window.fake)).toMatchObject({ opened: 10, live: 0 });
  expect(uploads).toBe(0);
});

test("urgent words never wait for voice, and stopping needs no server", async ({ page }) => {
  await page.goto("/birth-controls/patch");
  await page.getByRole("button", { name: "Ask about How it works" }).click();
  await speak(page, "I have chest pain");
  await button(page, "Ask").click();
  await expect(page.locator("[data-ask-care]")).toHaveAttribute("data-ask-care", "urgent");
  expect(questions).toBe(0);
  await box(page).fill("How does it work?");
  await page.keyboard.press("Enter");
  await button(page, "Play this step").click();
  await expect(player(page)).toHaveAttribute("data-playing", "true");
  await page.route("**/api/**", (r) => r.abort());
  await button(page, "Stop").click();
  await expect(player(page)).not.toHaveAttribute("data-playing", "true");
});

test("plainer words, the science, and going back", async ({ page }) => {
  await page.goto("/birth-controls/patch");
  await page.getByRole("button", { name: "Ask about How it works" }).click();
  await box(page).fill("How does it get into my body?");
  await page.keyboard.press("Enter");
  await expect(answer(page)).toContainText("first pass");
  await box(page).fill("Explain that more simply.");
  await page.keyboard.press("Enter");
  await expect(answer(page)).toContainText("Hormones move from the patch");
  await expect(player(page)).toHaveAttribute("data-step", "skin");
  await box(page).fill("Show me the science.");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-ask-deeper]")).toBeVisible();
  await box(page).fill("Go back.");
  await page.keyboard.press("Enter");
  await expect(notice(page)).toContainText("Back to what?");
  await notice(page).getByRole("button", { name: "Undo the last change" }).click();
  await expect(notice(page)).toContainText("Undone.");
});

test("voice off means no microphone button at all", async ({ page }) => {
  await page.route("**/api/ask", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { stage: "draft", groq: false, voice: "off", emergency: null } }) : r.continue()));
  await page.goto("/birth-controls/patch");
  await page.getByRole("button", { name: "Ask about How it works" }).click();
  await expect(box(page)).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Ask by voice" })).toHaveCount(0);
});

test("the recorder fits 320 pixels with 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/birth-controls/mini-pill");
  await page.addStyleTag({ content: "html{font-size:200%}" });
  await page.getByRole("button", { name: "Ask Ova", exact: true }).click();
  await button(page, "Ask by voice").click();
  for (const next of ["Use microphone", "Stop and transcribe"]) {
    const b = button(page, next);
    await b.scrollIntoViewIfNeeded();
    const size = (await b.boundingBox())!;
    expect(size.height).toBeGreaterThanOrEqual(44);
    expect(size.x + size.width).toBeLessThanOrEqual(320);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    if (next === "Use microphone") await b.click();
  }
});
