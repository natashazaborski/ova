import { expect, type Page } from "@playwright/test";

export const player = (page: Page) => page.locator(".explainer:visible");
export const picture = (page: Page) => player(page).locator("svg[data-scene]");
export const panel = (page: Page) => page.locator("[data-ask-panel]");
/** The newest answer. Earlier ones stay in the conversation above it. */
export const answer = (page: Page) => page.locator("[data-ask-answer]").last();
/** Opens the menu, then picks from it. */
export async function menu(page: Page, name: string | RegExp) {
  await panel(page).getByRole("button", { name: "Chat options" }).click();
  await panel(page).locator("[data-ask-menu]").getByRole(name === "Use AI" ? "switch" : "button", { name }).click();
}
export const source = (page: Page) => answer(page).getByRole("button", { name: "Source" }).click();
export const card = (page: Page) => page.locator("[data-term-card]");
type Clock = { time: number; playing: boolean; rate: number; duration: number; seek: (t: number) => void };
const held = (page: Page) => page.evaluate(() => (({ time, playing, rate, duration }) => ({ time, playing, rate, duration }))((window as unknown as { ovaExplainer: Clock }).ovaExplainer));
export const clock = held;
export const seek = (page: Page, t: number) => page.evaluate((v) => (window as unknown as { ovaExplainer: Clock }).ovaExplainer.seek(v), t);
export const control = (page: Page, name: string) => player(page).getByRole("button", { name, exact: true });
export async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(picture(page).first()).toBeVisible();
}
export async function more(page: Page) {
  const button = control(page, "More options");
  if ((await button.getAttribute("aria-expanded")) === "false") await button.click();
}
/** Goes to a numbered part from the More menu. */
export async function part(page: Page, name: string) {
  await more(page);
  await player(page).getByRole("listitem").getByRole("button", { name: new RegExp(`\\d\\. ${name}$`) }).click();
}
export async function open3d(page: Page) {
  await more(page);
  await page.getByRole("button", { name: "See the 3D model" }).click();
}
export const fits = async (page: Page, what = "") => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), what).toBeLessThanOrEqual(0);
/** Ordinary tests never reach Groq, even when a key is set on this machine. */
export const localOnly = (page: Page) => page.route("**/api/ask", (route) => (route.request().method() === "GET" ? route.fulfill({ json: { stage: "draft", groq: false, voice: "off", emergency: null } }) : route.continue()));
export const askOva = (page: Page) => page.getByRole("button", { name: "Ask Ova", exact: true }).click();
export async function ask(page: Page, question: string) {
  await page.getByRole("textbox", { name: "Your question" }).fill(question);
  await page.keyboard.press("Enter");
  await expect(panel(page).getByText(question, { exact: true }).first()).toBeVisible();
  await expect(panel(page).locator("[aria-busy=true]")).toHaveCount(0);
}
