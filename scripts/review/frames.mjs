/**
 * Pictures for the review packet: `npm run content:frames`.
 * Film frames come straight from the drawing code at each step's still moment.
 * The 3D models, the comparison page and the draft handout need `npm run dev`.
 * Everything goes in content/drafts/review, which Git ignores.
 */
import { chromium } from "@playwright/test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { openApp } from "./load.mjs";
import { mkdirSync, readFileSync } from "node:fs";

const OUT = "content/drafts/review/frames", BASE = process.env.OVA_URL ?? "http://localhost:3000";
mkdirSync(OUT, { recursive: true });
const app = await openApp();
const [{ EXPLAINERS }, { SCENES }, { Paints }, { pairStory }, { sceneTime }] = await Promise.all(["src/lib/explainer/registry.ts", "src/components/explainer/scenes/index.ts", "src/components/explainer/kit.tsx", "src/lib/content/pairs.ts", "src/lib/explainer/steps.ts"].map(app.load));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 720, height: 540 } });
const escape = (s) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
const empty = [];
async function draw(name, scene, at, high = 600) {
  const paint = { id: (n) => `f-${n}`, url: (n) => `url(#f-${n})` };
  const { art, labels } = scene(at, paint);
  const svg = renderToStaticMarkup(h("svg", { viewBox: `0 0 800 ${high}`, width: 720, height: (720 * high) / 800, xmlns: "http://www.w3.org/2000/svg" }, h(Paints, { paint }), art));
  const words = labels.filter((l) => l.show > 0.3);
  const tags = words.map((l) => `<span style="position:absolute;left:${(l.x / 800) * 100}%;top:${(l.y / high) * 100}%;transform:translate(-50%,-50%);font:600 15px system-ui;color:#35273E;background:#fffc;padding:2px 7px;border-radius:9px;max-width:46%;text-align:center">${escape(l.text)}</span>`).join("");
  await page.setContent(`<body style="margin:0;background:#FBF7F1"><div id="f" style="position:relative;width:720px;height:${(720 * high) / 800}px;overflow:hidden">${svg}${tags}</div></body>`);
  await page.locator("#f").screenshot({ path: `${OUT}/${name}.png` });
  if (!words.length) empty.push(name);
}
let films = 0;
for (const e of EXPLAINERS) {
  const scene = await SCENES[e.sceneId]();
  for (const s of e.steps) {
    await draw(`${e.id}.${s.id}`, scene, s.still);
    films += 1;
  }
}
const library = JSON.parse(readFileSync("content/drafts/Ova-Content-Draft.json", "utf8")), plain = JSON.parse(readFileSync("content/drafts/Ova-Plain-English.v1.json", "utf8"));
const story = pairStory(plain, library, "copper-iud", "hormonal-iud"), pairScene = await SCENES.compare(story.film.pair);
for (const s of story.film.steps) {
  await draw(`compare.${s.id}`, pairScene, sceneTime(story.film.steps, s.still), 500);
  films += 1;
}
await app.close();
console.log(`${films} film frames. Without labels: ${empty.join(", ") || "none"}`);

const up = await fetch(BASE).then((r) => r.ok, () => false);
if (!up) console.log("The site is not running, so the 3D views, comparison page and handout were skipped.");
else {
  const site = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", baseURL: BASE });
  const tab = await site.newPage();
  const done = [];
  for (const id of ["copper-iud", "hormonal-iud"]) try {
    await tab.goto(`/birth-controls/${id}`);
    const player = tab.locator(".explainer:visible");
    await player.locator("svg[data-scene]").first().waitFor();
    await player.getByRole("button", { name: "More options", exact: true }).click();
    await tab.getByRole("button", { name: "See the 3D model" }).click();
    const viewer = tab.locator(".viewer:visible").first();
    await viewer.locator("canvas").waitFor({ timeout: 60000 });
    await tab.waitForTimeout(6000);
    for (const [view, name] of [["Device", "object"], ["In context", "body"]]) {
      const button = tab.getByRole("button", { name: view, exact: true }).or(tab.getByRole("radio", { name: view, exact: true })).first();
      if (await button.count()) await button.click();
      await tab.waitForTimeout(3500);
      await viewer.screenshot({ path: `${OUT}/3d.${id}.${name}.png` });
      done.push(`3d.${id}.${name}`);
    }
  } catch (error) { console.log(`3D ${id}: ${error.message.split("\n")[0]}`); }
  try {
    await tab.goto("/compare?a=copper-iud&b=hormonal-iud");
    await tab.locator(".explainer:visible svg[data-scene]").first().waitFor();
    await tab.locator("details").evaluateAll((all) => all.forEach((d) => (d.open = true)));
    await tab.waitForTimeout(1500);
    await tab.screenshot({ path: "content/drafts/review/compare-iuds.png", fullPage: true });
    done.push("compare-iuds");
  } catch (error) { console.log(`Comparison: ${error.message.split("\n")[0]}`); }
  try {
    // The clinic's own draft preview. It is stamped as a draft and cannot be printed or shared there.
    await tab.goto("/clinical");
    await tab.getByRole("button", { name: "Copper IUD and Hormonal IUD", exact: true }).click();
    await tab.getByRole("button", { name: "Take-home guide", exact: true }).click();
    await tab.locator(".clinic-paper").waitFor();
    await tab.waitForTimeout(1200);
    await tab.locator(".clinic-paper").screenshot({ path: "content/drafts/review/handout-iuds.png" });
    done.push("handout-iuds");
  } catch (error) { console.log(`Handout: ${error.message.split("\n")[0]}`); }
  console.log(`From the site: ${done.join(", ")}`);
}
await browser.close();
