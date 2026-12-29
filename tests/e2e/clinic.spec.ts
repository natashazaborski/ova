import jsQR from "jsqr";
import { expect, test, type Page } from "@playwright/test";
import { METHOD_IDS } from "../../src/lib/content/ids";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const show = (page: Page) => page.locator(".clinic-show");
const player = (page: Page) => page.locator(".explainer:visible");
const IUDS = "Copper IUD and Hormonal IUD", ROUTES = "Patch and Vaginal ring";
async function open(page: Page) {
  await page.goto("/clinical");
  await expect(button(page, IUDS)).toBeVisible();
}
async function start(page: Page, example: string) {
  await open(page);
  await button(page, example).click();
  await expect(player(page).locator("svg[data-scene]")).toBeVisible();
}
/** Nothing on the page, or remembered by it, may name what was shown. */
async function expectBlank(page: Page) {
  await expect(page.getByRole("heading", { level: 1, name: "What would you like to show?" })).toBeVisible();
  await expect(page.locator("[data-clinic]")).toHaveAttribute("data-clinic", "start");
  await expect(page.locator(".clinic-show, .clinic-paper, [data-qr], [data-print-frame], canvas, [data-clinic-pair]")).toHaveCount(0);
  await expect(page.getByRole("searchbox")).toHaveValue("");
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe("/clinical");
  expect(await page.title()).toBe("Clinic mode · Ova");
  expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, history.state]))).not.toMatch(/iud|patch|ring|copper/i);
}

test("a whole visit: compare, explain, 3D, hand over, end, next person", async ({ page }) => {
  await start(page, IUDS);
  // Explain one difference, then switch. Picture, caption and method agree.
  await player(page).getByRole("button", { name: "Harmful to sperm" }).click();
  await expect(show(page)).toHaveAttribute("data-clinic-method", "copper-iud");
  await page.getByRole("group", { name: "Method shown" }).getByRole("button", { name: "Hormonal IUD" }).click();
  await expect(show(page)).toHaveAttribute("data-clinic-method", "hormonal-iud");
  await expect(player(page)).toHaveAttribute("data-explainer", "hormonal-iud");
  await expect(player(page)).toHaveAttribute("data-step", "mucus");
  await expect(page.locator("[data-clinic-words][data-lit]")).toHaveAttribute("data-clinic-words", "hormonal-iud");
  const caption = await page.locator('[data-clinic-words="hormonal-iud"] p').last().innerText();
  await expect(player(page).getByText(caption, { exact: true }).first()).toBeVisible();

  await button(page, "3D model").click();
  await expect(page.locator(".viewer")).toHaveAttribute("data-status", "ready", { timeout: 60_000 });
  await expect(page.locator(".viewer")).toHaveAttribute("data-subject", "hormonal-iud");
  await button(page, "In context").click();
  await expect(page.locator("canvas")).toHaveCount(1);
  await page.getByRole("group", { name: "Method shown" }).getByRole("button", { name: "Copper IUD" }).click();
  await expect(page.locator(".viewer")).toHaveAttribute("data-subject", "copper-iud");
  await expect(page.locator("canvas")).toHaveCount(1);

  await button(page, "Compare").click();
  await expect(page.locator('[data-clinic-row="benefits"]')).toContainText("Hormone-free");
  await expect(page.locator("canvas")).toHaveCount(0);
  await button(page, "Take-home guide").click();
  await expect(page.locator('[data-handoff="locked"]')).toContainText("No take-home guide has been approved yet");
  await expect(page.locator(".clinic-paper [data-handout-flag]")).toContainText("Cannot be shared");
  for (const name of ["Show QR code", "Copy link", "Print or save as PDF"]) await expect(button(page, name)).toBeDisabled();

  await button(page, "End session").click();
  await expectBlank(page);
  await button(page, ROUTES).click();
  await expect(player(page)).toHaveAttribute("data-explainer", "patch");
  await expect(button(page, "3D model")).toHaveCount(0);
  await player(page).getByRole("button", { name: "Through the skin" }).click();
  await page.getByRole("group", { name: "Method shown" }).getByRole("button", { name: "Vaginal ring" }).click();
  await expect(player(page)).toHaveAttribute("data-step", "wall");
  await expect(page.getByText(/IUD/)).toHaveCount(0);
});

test("a tap during loading still starts the visit", async ({ page }) => {
  for (let i = 0; i < 6; i++) {
    await page.goto("/clinical", { waitUntil: "commit" });
    await button(page, IUDS).click();
    await expect(show(page), `try ${i + 1}`).toHaveAttribute("data-clinic-method", "copper-iud");
    await page.waitForTimeout(250);
    await expect(show(page)).toBeVisible();
  }
});

test("Back, Forward, reload and a restored tab never bring a visit back", async ({ page }) => {
  await page.goto("/");
  await start(page, IUDS);
  await button(page, "Compare").click();
  await button(page, "End session").click();
  await expectBlank(page);
  await page.goBack();
  await expect(page).toHaveURL(/3000\/$/);
  await page.goForward();
  await expectBlank(page);
  await page.reload();
  await expectBlank(page);
  // Leaving without ending counts as ending.
  await button(page, ROUTES).click();
  await expect(player(page)).toBeVisible();
  await page.goBack();
  await page.goForward();
  await expectBlank(page);
  await button(page, ROUTES).click();
  await expect(player(page)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expectBlank(page);
});

test("a late answer from an ended visit is ignored", async ({ page }) => {
  await start(page, IUDS);
  let release = () => {};
  const held = new Promise<void>((go) => (release = go));
  await page.route("**/api/handoff", async (route) => {
    await held;
    await route.fulfill({ json: { origin: "http://localhost:3000", url: "http://localhost:3000/take-home/hormonal-iud--and--copper-iud", blockers: [], guide: null } }).catch(() => {});
  });
  await button(page, "Take-home guide").click();
  await button(page, "End session").click();
  release();
  await page.waitForTimeout(500);
  await expectBlank(page);
});

test("a quiet visit warns, can be kept, and then clears itself", async ({ page }) => {
  await page.clock.install();
  await start(page, IUDS);
  await page.clock.runFor(4 * 60_000);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.clock.runFor(20_000);
  const warning = page.getByRole("dialog", { name: "Still presenting?" });
  await expect(warning).toBeVisible();
  await expect(button(page, "Keep presenting")).toBeFocused();
  await button(page, "Keep presenting").click();
  await expect(warning).toHaveCount(0);
  await expect(show(page)).toBeVisible();
  await page.clock.runFor(4 * 60_000 + 20_000);
  await expect(warning).toBeVisible();
  // A stray touch is not a yes.
  await page.mouse.click(5, 5);
  await page.clock.runFor(50_000);
  await expect(warning).toHaveCount(0);
  await expectBlank(page);
});

test("a tablet that slept clears the visit as it wakes", async ({ page }) => {
  await page.clock.install();
  await start(page, ROUTES);
  await page.clock.setSystemTime(Date.now() + 3 * 3_600_000);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expectBlank(page);
});

test("ending in one tab ends the other", async ({ page, context }) => {
  await start(page, IUDS);
  const second = await context.newPage();
  await start(second, ROUTES);
  await button(second, "End session").click();
  await expectBlank(second);
  await expectBlank(page);
  await second.close();
});

test("starts clean after someone else used the patient pages", async ({ page }) => {
  await page.route("**/api/ask", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { stage: "draft", groq: true, voice: "groq", emergency: null } }) : r.continue()));
  await page.goto("/appointment");
  await page.getByLabel("Write your own").fill("A private question");
  await page.getByRole("button", { name: "Add", exact: true }).last().click();
  await page.locator('footer a[href="/clinical"]').click();
  await expect(button(page, IUDS)).toBeVisible();
  await expect(page.getByText("A private question")).toHaveCount(0);
  await page.getByRole("link", { name: /^Exit/ }).click();
  await page.goto("/appointment");
  await expect(page.getByText("Questions you add will show up here.")).toBeVisible();
});

test("no AI, sound, tracking or outside requests in a whole visit", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => asked.push(`${r.method()} ${r.url()} ${r.postData() ?? ""}`));
  await page.addInitScript(() => {
    (window as unknown as { heard: number }).heard = 0;
    const count = () => void (window as unknown as { heard: number }).heard++;
    navigator.mediaDevices.getUserMedia = () => (count(), Promise.reject(new Error("no")));
    window.speechSynthesis.speak = count;
  });
  await start(page, IUDS);
  await player(page).getByRole("button", { name: /Play explanation/ }).click();
  await page.waitForTimeout(600);
  // Selecting words offers nothing here, and there is no question box.
  await page.locator("[data-clinic-words] p").first().selectText();
  await page.waitForTimeout(400);
  await expect(page.locator("[data-ask-selection], [data-ask-open], [data-ask-panel]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Ask Ova|Ask by voice|Read aloud/ })).toHaveCount(0);
  await button(page, "Compare").click();
  await button(page, "Take-home guide").click();
  await button(page, "Try the handoff with a sample").click();
  await button(page, "Show QR code").click();
  await button(page, "End session").click();
  expect(asked.filter((r) => !/^\w+ (http|ws):\/\/localhost:3000\/|^GET (data|blob):/.test(r))).toEqual([]);
  expect(asked.filter((r) => /api\/(ask|transcribe)/.test(r))).toEqual([]);
  const sent = asked.filter((r) => r.startsWith("POST") && r.includes("/api/"));
  expect(sent.length).toBeGreaterThan(0);
  for (const r of sent) expect(r).toMatch(/\/api\/handoff \{"ids":\["copper-iud","hormonal-iud"\]\}$/);
  expect(await page.evaluate(() => (window as unknown as { heard: number }).heard)).toBe(0);
});

test("the sample QR code scans, and nothing real can be opened, copied or printed", async ({ page, context }) => {
  await start(page, IUDS);
  await button(page, "Take-home guide").click();
  await button(page, "Try the handoff with a sample").click();
  await button(page, "Show QR code").click();
  const qr = page.locator("[data-qr]");
  await expect(qr).toBeInViewport({ ratio: 0.9 });
  const png = (await qr.screenshot()).toString("base64");
  const image = await page.evaluate(async (data) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(picture.width, picture.height), pen = canvas.getContext("2d")!;
    pen.drawImage(picture, 0, 0);
    return { width: picture.width, height: picture.height, data: [...pen.getImageData(0, 0, picture.width, picture.height).data] };
  }, png);
  expect(jsQR(new Uint8ClampedArray(image.data), image.width, image.height)?.data).toBe("https://ova-sample.example/take-home/sample");
  await expect(page.locator(".clinic-paper")).toContainText("Not medical information");
  await expect(page.locator(".clinic-paper")).not.toContainText(/IUD|copper/i);

  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await button(page, "Copy link").click();
  await expect(page.getByRole("status").filter({ hasText: "Link copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("https://ova-sample.example/take-home/sample");
  // The neutral link names nothing.
  await page.getByRole("radio", { name: /All of Ova/ }).check();
  await expect(page.locator("[data-handoff-url]")).toHaveText("https://ova-sample.example/");
  await expect(qr).toHaveCount(0);

  for (const id of METHOD_IDS) {
    await page.goto(`/take-home/${id}`);
    await expect(page.locator('[data-handout="none"]')).toBeVisible();
  }
  await page.goto("/take-home/hormonal-iud--and--copper-iud");
  await expect(page.locator("main")).not.toContainText(/IUD|Hormone-free/);
});

test("prints the sample on Letter and A4, and nothing from the visit", async ({ page, isMobile }) => {
  test.skip(isMobile, "Paper is the same from any screen.");
  // Notes what would be printed. This also runs inside the print frame.
  await page.addInitScript(() => (window.print = () => void ((window.top as unknown as { printed: string }).printed = location.pathname)));
  await page.goto("/take-home/sample");
  await expect(page.locator('[data-handout="sample"]')).toBeVisible();
  for (const [format, width] of [["Letter", 612], ["A4", 595]] as const) {
    const pdf = await page.pdf({ format, preferCSSPageSize: false });
    const text = pdf.toString("latin1");
    expect((text.match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length, format).toBeLessThanOrEqual(2);
    expect(Math.abs(Number(/\/MediaBox\s*\[0 0 ([\d.]+)/.exec(text)![1]) - width)).toBeLessThan(2);
  }
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: /Print/ })).toBeHidden();
  await expect(page.locator("[data-handout-flag]")).toBeVisible();
  await page.emulateMedia({ media: "screen" });

  await start(page, IUDS);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".clinic-print-note")).toBeVisible();
  await expect(show(page)).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  // The print button prints the patient's page, not this one.
  await button(page, "Take-home guide").click();
  await button(page, "Try the handoff with a sample").click();
  await button(page, "Print or save as PDF").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed?: string }).printed), { timeout: 20_000 }).toBe("/take-home/sample");
  await button(page, "End session").click();
  await expectBlank(page);
});

for (const [name, width, height] of [["landscape tablet", 1180, 820], ["portrait tablet", 820, 1180], ["tablet at 200%", 512, 384], ["phone", 390, 844]] as const)
  test(`controls stay in reach: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await start(page, IUDS);
    for (const view of ["Show how it works", "Compare", "Take-home guide"]) {
      await button(page, view).click();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      for (const control of ["Show how it works", "Compare", "Take-home guide", "When to get help", "End session"]) {
        await expect(button(page, control)).toBeInViewport({ ratio: 0.95 });
        const box = (await button(page, control).boundingBox())!;
        expect(Math.min(box.width, box.height), control).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), view).toBeLessThanOrEqual(0);
    }
    await button(page, "When to get help").click();
    await expect(page.locator("#clinic-help")).toContainText("911");
  });

test("works by keyboard, without WebGL, and with less motion", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
  await page.goto("http://localhost:3000/clinical");
  await page.waitForTimeout(800);
  await button(page, IUDS).focus();
  await page.keyboard.press("Enter");
  await expect(player(page)).toBeVisible();
  await button(page, "3D model").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".viewer").getByRole("alert")).toContainText("2D drawing");
  await page.getByRole("button", { name: "Copper wire", exact: true }).first().focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-clinic-words]")).toContainText("Copper is harmful to sperm");
  await button(page, "Compare").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-clinic-row="benefits"]')).toBeVisible();
  await button(page, "End session").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expectBlank(page);
  await context.close();
});

test("search and any pair of methods start in two taps", async ({ page }) => {
  await open(page);
  await page.getByRole("searchbox").fill("implant");
  await page.locator('[data-method="implant"]').click();
  await expect(show(page)).toHaveAttribute("data-clinic-method", "implant");
  await button(page, "Compare").click();
  await page.locator('[data-method="emergency"]').click();
  await expect(page.locator("[data-clinic-pair]")).toContainText("different purposes");
  await expect(page.locator('[data-clinic-row="typical-use"]')).toHaveCount(0);
  await button(page, "End session").click();
  await button(page, "Compare two methods").click();
  await page.locator('[data-method="shot"]').click();
  await expect(page.getByText("Choose the second method")).toBeVisible();
  await page.locator('[data-method="condoms"]').click();
  await expect(page.getByRole("group", { name: "Method shown" })).toContainText("Condoms");
});
