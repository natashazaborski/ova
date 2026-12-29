import { expect, test, type Page } from "@playwright/test";

/** Software rendering is slow, so 3D gets more time than the rest. */
test.describe.configure({ timeout: 120_000 });

const viewer = (page: Page) => page.locator(".viewer:visible");
const ready = (page: Page) => expect(viewer(page)).toHaveAttribute("data-status", "ready", { timeout: 45_000 });
const canvases = (page: Page) => page.locator("canvas").count();
const inspect = (page: Page) =>
  page.evaluate(() => (window as unknown as { ovaViewer: { inspect: () => { pose: number[]; meshes: string[] } } }).ovaViewer.inspect());
const methodSwitch = (page: Page, name: string) => page.getByRole("group", { name: "Method shown" }).getByRole("button", { name });
const near = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

/** Chooses from the Parts list, which then closes to show the part. */
async function choosePart(page: Page, name: string) {
  const list = viewer(page).getByRole("button", { name: "Parts", exact: true });
  if ((await list.getAttribute("aria-expanded")) === "false") await list.click();
  await viewer(page).getByRole("listitem").getByRole("button", { name, exact: true }).click();
}

/** Any error on the page fails the test. React Three Fiber's own notice is allowed. */
function watch(page: Page, allow: RegExp[] = []) {
  const problems: string[] = [];
  const expected = [/THREE\.Clock/, /GPU stall/, /GL Driver Message/, ...allow];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => {
    if (["error", "warning"].includes(m.type()) && !expected.some((r) => r.test(m.text()))) problems.push(m.text());
  });
  return problems;
}

test("the whole demo: device, copper wire, cutaway, switch, lining, and back to the same place", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/compare?a=copper-iud&b=hormonal-iud");
  await page.locator('[data-row="difference"]').scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "View in 3D" }).click();
  await ready(page);
  expect((await inspect(page)).meshes).toEqual(expect.arrayContaining(["frame", "stem", "coil", "threads_free"]));

  const start = (await inspect(page)).pose;
  await page.getByRole("button", { name: "Turn right" }).click();
  await expect.poll(async () => near((await inspect(page)).pose, start)).toBeGreaterThan(1);
  await choosePart(page, "Copper wire");
  await expect(viewer(page)).toHaveAttribute("data-target", "coil");
  await expect(viewer(page).locator('[data-label="coil"]')).toBeVisible();
  await expect(page.locator('[data-answer="copper-iud"]:visible')).toContainText("Copper is harmful to sperm.");

  await page.getByRole("button", { name: "See where it sits" }).click();
  await expect.poll(async () => (await inspect(page)).meshes, { timeout: 45_000 }).toContain("uterus_section");

  // A copper label must not survive the switch.
  const turned = (await inspect(page)).pose;
  await methodSwitch(page, "Hormonal IUD").click();
  await expect(viewer(page)).toHaveAttribute("data-target", "");
  await expect(viewer(page).locator("[data-label]")).toHaveCount(0);
  await expect.poll(async () => (await inspect(page)).meshes, { timeout: 45_000 }).toContain("reservoir");
  const after = await inspect(page);
  expect(after.meshes).not.toContain("coil");
  expect(near(after.pose, turned)).toBeLessThan(0.05);

  await choosePart(page, "Uterine lining");
  await expect(viewer(page)).toHaveAttribute("data-target", "lining");
  await expect(page.locator('[data-answer="hormonal-iud"]:visible')).toContainText("very thin");
  expect(near((await inspect(page)).pose, turned)).toBeLessThan(0.05);
  expect((await inspect(page)).meshes).toContain("lining_thin");
  expect(await canvases(page)).toBe(1);

  // To a guide and back: same pair, topic, method, mode and camera.
  const scroll = await page.evaluate(() => scrollY);
  await page.getByRole("link", { name: "Hormonal IUD guide" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Hormonal IUD", exact: true })).toBeVisible();
  await expect.poll(() => canvases(page), { timeout: 20_000 }).toBe(0);
  await page.getByRole("link", { name: "Back to comparison" }).click();
  await ready(page);
  await expect(viewer(page)).toHaveAttribute("data-target", "lining");
  await expect.poll(() => page.evaluate((y) => Math.abs(scrollY - y), scroll)).toBeLessThan(6);
  expect(near((await inspect(page)).pose, turned)).toBeLessThan(0.05);

  await page.getByRole("button", { name: "Return to 2D" }).click();
  await expect(page.locator(".stage:visible")).toHaveAttribute("data-target", "lining");
  await expect.poll(() => canvases(page)).toBe(0);
  expect(problems).toEqual([]);
});

test("a tap picks a mesh, a drag only turns the model", async ({ page, isMobile }) => {
  test.skip(isMobile, "mouse only");
  await page.goto("/anatomy");
  await page.getByRole("button", { name: "View in 3D" }).click();
  await ready(page);
  await viewer(page).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 70));
  const box = (await viewer(page).boundingBox())!;
  const at = (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;

  // The person's left ovary is on the right of the screen.
  await page.mouse.click(...at(0.785, 0.335));
  await expect(viewer(page)).toHaveAttribute("data-target", "ovary-left");
  await expect(page.getByRole("button", { name: "Find left ovary on the model" })).toHaveAttribute("aria-pressed", "true");

  const before = (await inspect(page)).pose;
  await page.mouse.move(...at(0.5, 0.3));
  await page.mouse.down();
  await page.mouse.move(...at(0.7, 0.32), { steps: 6 });
  await page.mouse.up();
  await expect(viewer(page)).toHaveAttribute("data-target", "ovary-left");
  await expect.poll(async () => near((await inspect(page)).pose, before)).toBeGreaterThan(1);

  await page.getByRole("button", { name: "Cutaway" }).click();
  await expect.poll(async () => (await inspect(page)).meshes).toContain("lining_usual");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(viewer(page)).toHaveAttribute("data-target", "");
});

test("a wheel over an untouched model scrolls the page", async ({ page, isMobile }) => {
  test.skip(isMobile, "mouse only");
  await page.goto("/anatomy");
  await page.getByRole("button", { name: "View in 3D" }).click();
  await ready(page);
  const { pose } = await inspect(page);
  await viewer(page).hover();
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  expect((await inspect(page)).pose).toEqual(pose);
});

test("touch is handed over only on request", async ({ page, isMobile }) => {
  test.skip(!isMobile, "touch only");
  await page.goto("/birth-controls/copper-iud");
  await page.getByRole("button", { name: "3D model" }).tap();
  await ready(page);
  const action = () => page.locator("canvas").evaluate((el) => getComputedStyle(el).touchAction);
  expect(await action()).toContain("pan-y");
  await page.getByRole("button", { name: "Move the model by touch" }).tap();
  expect(await action()).toBe("none");
  await page.getByRole("button", { name: "Done moving the model" }).tap();
  expect(await action()).toContain("pan-y");
  // Every control is big enough for a finger.
  for (const button of await viewer(page).getByRole("button").all()) {
    const size = await button.boundingBox();
    if (size) expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole("button", { name: "Animation", exact: true }).tap();
  await expect.poll(() => canvases(page)).toBe(0);
});

test("works by keyboard alone with reduced motion", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/birth-controls/hormonal-iud");
  await page.getByRole("button", { name: "3D model" }).focus();
  await page.keyboard.press("Enter");
  await ready(page);
  await viewer(page).getByRole("button", { name: "Parts" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(viewer(page)).toHaveAttribute("data-target", "reservoir");
  await expect(page.locator(".passage[data-active]").first()).toContainText("releases progestin");
  await page.keyboard.press("Escape");
  await expect(viewer(page).locator("ul")).toBeHidden();

  const { pose } = await inspect(page);
  await page.getByRole("button", { name: "Focus on hormone reservoir" }).focus();
  await page.keyboard.press("Enter");
  await expect.poll(async () => near((await inspect(page)).pose, pose)).toBeGreaterThan(1);
  await page.getByRole("button", { name: "Go deeper", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#hormonal-iud-how details")).toHaveAttribute("open", "");
});

test("without WebGL the drawing and text still teach the same thing", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith("webgl") ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });
  await page.goto("/compare?a=copper-iud&b=hormonal-iud&topic=cycle&mode=3d");
  await expect(viewer(page).getByRole("alert")).toContainText("This is the 2D drawing.");
  await expect(page.locator(".stage:visible")).toHaveAttribute("data-target", "lining");
  await methodSwitch(page, "Hormonal IUD").click();
  await expect(page.locator('[data-answer="hormonal-iud"]:visible')).toContainText("very thin");
  await viewer(page).getByRole("button", { name: "Try again" }).click();
  await expect(viewer(page).getByRole("alert")).toBeVisible();
  expect(await canvases(page)).toBe(0);
});

test("a failed download shows the drawing, and trying again recovers", async ({ page }) => {
  let blocked = true;
  await page.route("**/draft-models/**", (route) => (blocked ? route.abort() : route.continue()));
  await page.goto("/anatomy");
  await page.getByRole("button", { name: "View in 3D" }).click();
  await expect(viewer(page)).toHaveAttribute("data-status", "failed", { timeout: 30_000 });
  await expect(page.locator(".stage:visible")).toBeVisible();
  await page.getByRole("button", { name: /^Find uterus on/ }).click();
  await expect(page.locator('[data-highlight="uterus"]')).toHaveCount(1);
  blocked = false;
  await viewer(page).getByRole("button", { name: "Try again" }).click();
  await ready(page);
  await expect(viewer(page)).toHaveAttribute("data-target", "uterus");
});

test("a lost graphics context falls back and recovers", async ({ page }) => {
  await page.goto("/birth-controls/copper-iud");
  await page.getByRole("button", { name: "3D model" }).click();
  await ready(page);
  await page.locator("canvas").evaluate((el: HTMLCanvasElement) => el.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext());
  await expect(viewer(page).getByRole("alert")).toBeVisible();
  await expect(page.locator(".stage:visible")).toBeVisible();
  await viewer(page).getByRole("button", { name: "Try again" }).click();
  await ready(page);
});

test("opening and closing ten times leaves nothing behind", async ({ page, isMobile }) => {
  test.skip(isMobile, "same code path");
  const problems = watch(page);
  await page.goto("/compare?a=copper-iud&b=hormonal-iud");
  for (let i = 0; i < 10; i++) {
    await page.getByRole("button", { name: "View in 3D" }).click();
    await ready(page);
    expect(await canvases(page)).toBe(1);
    await expect(page.getByRole("toolbar")).toHaveCount(1);
    await page.getByRole("button", { name: "Return to 2D" }).click();
    await expect.poll(() => canvases(page)).toBe(0);
  }
  expect(problems).toEqual([]);
});

test("rapid switching ends on the last choice", async ({ page, isMobile }) => {
  test.skip(isMobile, "same code path");
  // The first device answers last.
  await page.route("**/device-copper.glb", async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });
  await page.goto("/compare?a=copper-iud&b=hormonal-iud&mode=3d");
  await methodSwitch(page, "Hormonal IUD").click();
  await methodSwitch(page, "Copper IUD").click();
  await methodSwitch(page, "Hormonal IUD").click();
  await ready(page);
  await page.waitForTimeout(2500);
  const { meshes } = await inspect(page);
  expect(meshes).toContain("reservoir");
  expect(meshes).not.toContain("coil");
  await expect(viewer(page)).toHaveAttribute("data-subject", "hormonal-iud");
});

test("3D code and models are not fetched until asked for, and the layout fits", async ({ page }) => {
  const models: string[] = [];
  page.on("request", (r) => r.url().includes("draft-models") && models.push(r.url()));
  for (const path of ["/", "/birth-controls/copper-iud", "/anatomy"]) {
    await page.goto(path);
    await page.waitForTimeout(500);
  }
  expect(models).toEqual([]);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ["/compare?a=copper-iud&b=hormonal-iud&topic=cycle&mode=3d", "/anatomy"]) {
    await page.goto(path);
    if (path === "/anatomy") await page.getByRole("button", { name: "View in 3D" }).click();
    await ready(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("a drag that ends where it began turns nothing on, and the list gets out of the way", async ({ page, isMobile }) => {
  test.skip(isMobile, "Dragging by mouse.");
  await page.goto("/birth-controls/copper-iud");
  await page.getByRole("button", { name: "3D model" }).click();
  await ready(page);
  await choosePart(page, "Threads");
  await expect(viewer(page).getByRole("list")).toBeHidden();
  await expect(viewer(page).getByRole("button", { name: "Parts", exact: true })).toBeFocused();
  const label = (await viewer(page).locator("canvas").boundingBox())!;
  const x = label.x + label.width / 2, y = label.y + label.height * 0.4;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 50, y, { steps: 3 });
  await page.mouse.move(x, y, { steps: 3 });
  await page.mouse.up();
  await expect(viewer(page)).toHaveAttribute("data-target", "threads");
});
