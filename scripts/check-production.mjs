/**
 * Proves that a finished production build contains no draft wording.
 * Run after `npm run build`. Scans the build output, then starts the site
 * and scans what each route sends.
 */
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const DRAFT = "content/drafts/Ova-Content-Draft.json";
const PORT = 3217;
if (!existsSync(".next/BUILD_ID")) throw new Error("Run `npm run build` first.");
if (!existsSync(DRAFT)) throw new Error(`${DRAFT} is needed as the list of phrases to look for.`);

// Long runs of plain characters survive HTML and JSON escaping unchanged.
const phrases = new Set();
(function collect(value) {
  if (typeof value === "string") {
    for (const raw of value.split(/["'&<>\n\\*]/)) {
      const part = raw.trim();
      // Wording has spaces. Routes and hashes do not, and routes are public.
      if (part.length >= 28 && part.includes(" ")) phrases.add(part);
    }
  } else if (value && typeof value === "object") Object.values(value).forEach(collect);
})(JSON.parse(readFileSync(DRAFT, "utf8")));
const CAPTIONS = "content/drafts/Ova-Explainer-Captions.json";
if (existsSync(CAPTIONS)) for (const entry of Object.values(JSON.parse(readFileSync(CAPTIONS, "utf8")).entries)) [entry.description, ...Object.values(entry.steps).map((s) => s.caption), ...Object.values(entry.steps).map((s) => s.name).filter((n) => n.length > 15)].forEach((text) => phrases.add(text.split(/["'’]/)[0].trim()));
// Labels that exist only in the unreviewed drawings.
for (const label of ["Stored in the muscle", "Sperm held back", "Fluid stays inside", "Implant under the skin", "Egg stays in the ovary"]) phrases.add(label);

const list = [...phrases];
const leaks = [];
const scan = (where, text) => {
  const hit = list.find((phrase) => text.includes(phrase));
  if (hit) leaks.push(`${where}: "${hit}"`);
};

const publicModels = existsSync("public") ? readdirSync("public", { recursive: true }).filter((f) => /\.(glb|gltf)$/.test(String(f))) : [];
for (const file of publicModels) leaks.push(`public/${file}: 3D models may not be public before review`);

let files = 0;
(function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    // .next/dev belongs to the local dev server and is never deployed.
    if (entry.isDirectory()) {
      if (full !== path.join(".next", "dev")) walk(full);
    } else {
      files += 1;
      if (entry.name.endsWith(".glb")) leaks.push(`${full}: a draft model is in the build`);
      const text = readFileSync(full, "utf8");
      scan(full, text);
      if (entry.name.endsWith(".nft.json") && text.includes("Ova-Content-Draft")) leaks.push(`${full}: lists the draft for deployment`);
    }
  }
})(".next");

const ids = ["combined-pill", "patch", "ring", "mini-pill", "shot", "implant", "hormonal-iud", "copper-iud", "condoms", "emergency", "permanent"];
const models = ["anatomy", "device-copper", "device-hormonal"].map((name) => `/draft-models/${name}.glb`);
const routes = ["/", "/birth-controls", "/birth-controls?goal=using", "/compare", "/compare?a=copper-iud&b=hormonal-iud", "/anatomy", "/search", "/explore", "/appointment", "/content/drafts/Ova-Content-Draft.json", ...ids.map((id) => `/birth-controls/${id}`), ...models];

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { stdio: "ignore" });
try {
  const base = `http://localhost:${PORT}`;
  for (let i = 0; ; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) break;
    if (i > 60) throw new Error("The production server did not start.");
    await new Promise((r) => setTimeout(r, 500));
  }
  for (const route of routes) {
    for (const headers of [{}, { RSC: "1" }]) {
      const response = await fetch(base + route, { headers });
      scan(`${route} (${response.status})`, await response.text());
      if (route.endsWith(".glb") && response.status !== 404) leaks.push(`${route}: a draft model was served (${response.status})`);
      if (response.status >= 500) leaks.push(`${route}: returned ${response.status}`);
    }
  }
  const guide = await (await fetch(`${base}/birth-controls/copper-iud`)).text();
  const reviewed = existsSync("content/reviewed/library.json");
  if (!reviewed && !guide.includes("published yet")) leaks.push("Guides do not show the unpublished page.");
} finally {
  server.kill();
}

if (leaks.length > 0) {
  console.error(`FAILED\n${leaks.join("\n")}`);
  process.exit(1);
}
console.log(`Passed. ${list.length} draft phrases checked against ${files} build files and ${routes.length} routes.`);
