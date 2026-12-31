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
function collect(value) {
  if (typeof value === "string") {
    for (const raw of value.split(/["'&<>\n\\*]/)) {
      const part = raw.trim();
      // Wording has spaces. Routes and hashes do not, and routes are public.
      if (part.length >= 28 && part.includes(" ")) phrases.add(part);
    }
  } else if (value && typeof value === "object") Object.values(value).forEach(collect);
}
collect(JSON.parse(readFileSync(DRAFT, "utf8")));
// The first captions, the plain-English layer, its narration scripts and comparisons.
const EXTRA = ["Ova-Explainer-Captions.json", "Ova-Plain-English-Draft.json", "Ova-Plain-English.v1.json"].filter((f) => existsSync(`content/drafts/${f}`));
for (const file of EXTRA) collect(JSON.parse(readFileSync(`content/drafts/${file}`, "utf8")));
// Proposed corrections and findings from the review packet are drafts too.
if (existsSync("content/drafts/review/evidence.mjs")) {
  const { RULES, OMISSIONS, VISUALS } = await import("../content/drafts/review/evidence.mjs");
  for (const r of RULES) collect([r[5]?.was, r[5]?.to, r[5]?.note]);
  collect([OMISSIONS.map((o) => o[3]), VISUALS.map((v) => v[2])]);
}
// The statements Ask Ova may send to Groq have not been approved either.
if (existsSync("content/drafts/Ova-Facts.v1.json")) collect(JSON.parse(readFileSync("content/drafts/Ova-Facts.v1.json", "utf8")).facts.map((f) => f.says));
// Nor has any effectiveness figure, or the words about correct use and who disagrees.
if (existsSync("content/drafts/Ova-Effectiveness.v1.json")) {
  const { correctUse, records } = JSON.parse(readFileSync("content/drafts/Ova-Effectiveness.v1.json", "utf8"));
  collect([Object.values(correctUse).map((c) => c.text), records.map((r) => r.note)]);
}
// Labels that exist only in the unreviewed drawings.
for (const label of ["Stored in the muscle", "Sperm held back", "Fluid stays inside", "Implant under the skin", "Egg stays here", "Only a little LH", "Dashed line: a usual period", "Works for years, with nothing to do each day"]) phrases.add(label);

const list = [...phrases];
const leaks = [];
const scan = (where, text) => {
  const hit = list.find((phrase) => text.includes(phrase));
  if (hit) leaks.push(`${where}: "${hit}"`);
};

const publicAudio = existsSync("public") ? readdirSync("public", { recursive: true }).filter((f) => /\.(mp3|m4a|ogg|wav)$/.test(String(f))) : [];
for (const file of publicAudio) leaks.push(`public/${file}: narration may not be public before review`);
const publicModels = existsSync("public") ? readdirSync("public", { recursive: true }).filter((f) => /\.(glb|gltf)$/.test(String(f))) : [];
for (const file of publicModels) leaks.push(`public/${file}: 3D models may not be public before review`);

// Nothing about the AI provider belongs in files that browsers download.
let clientFiles = 0;
(function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else {
      clientFiles += 1;
      const hit = /GROQ_API_KEY|GROQ_MODEL|GROQ_STT_MODEL|whisper-large|api\.groq\.com|gsk_[A-Za-z0-9]{8}/.exec(readFileSync(full, "utf8"));
      if (hit) leaks.push(`${full}: mentions ${hit[0].slice(0, 12)}`);
      // The voice maker stays on the developer's machine.
      if (/kokoro|onnxruntime|ort-wasm|phonemizer|@huggingface/i.test(readFileSync(full, "utf8"))) leaks.push(`${full}: holds part of the voice generator`);
    }
  }
})(".next/static");

let files = 0;
(function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    // .next/dev belongs to the local dev server and is never deployed.
    if (entry.isDirectory()) {
      if (full !== path.join(".next", "dev")) walk(full);
    } else {
      files += 1;
      if (/\.(mp3|m4a|ogg|wav)$/.test(entry.name)) leaks.push(`${full}: narration is in the build`);
      if (entry.name.endsWith(".glb")) leaks.push(`${full}: a draft model is in the build`);
      const text = readFileSync(full, "utf8");
      scan(full, text);
      if (entry.name.endsWith(".nft.json") && /Ova-(Content-Draft|Plain-English|Explainer-Captions|Facts|Effectiveness)|drafts[\\/]+(audio|review)/.test(text)) leaks.push(`${full}: lists the draft for deployment`);
    }
  }
})(".next");

const ids = ["combined-pill", "patch", "ring", "mini-pill", "shot", "implant", "hormonal-iud", "copper-iud", "condoms", "emergency", "permanent"];
const models = ["anatomy", "device-copper", "device-hormonal"].map((name) => `/draft-models/${name}.glb`);
const TAKES = existsSync("content/drafts/audio/tracks.json") ? Object.values(JSON.parse(readFileSync("content/drafts/audio/tracks.json", "utf8")).tracks).slice(0, 5).map((t) => `/draft-audio/${t.file}`) : [];
const AUDIO = [...TAKES, "/draft-audio/patch.mp3", "/draft-audio/tracks.json", "/content/drafts/audio/patch.mp3"];
const routes = ["/", "/birth-controls", "/birth-controls?goal=using", "/compare", "/compare?a=copper-iud&b=hormonal-iud", "/anatomy", "/search", "/explore", "/appointment", "/clinical", "/take-home/sample", "/take-home/hormonal-iud--and--copper-iud", ...ids.map((id) => `/take-home/${id}`), "/content/drafts/Ova-Content-Draft.json", ...ids.map((id) => `/birth-controls/${id}`), ...models, ...AUDIO, "/content/drafts/Ova-Plain-English.v1.json", "/content/drafts/review/Claims.csv", "/content/drafts/Ova-Effectiveness.v1.json", "/content/drafts/review/Effectiveness-Decisions.md", "/?method=ring", "/content/drafts/review/IUD-Review.md", "/content/drafts/review/frames/3d.copper-iud.body.png"];

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { stdio: "ignore", env: { ...process.env, OVA_ASK_MODE: "groq", GROQ_API_KEY: "not-a-real-key", OVA_PUBLIC_ORIGIN: "https://ova-release.example", OVA_VOICE_MODE: process.env.CHECK_VOICE_MODE ?? "groq" } });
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
      if (AUDIO.includes(route) && response.status !== 404) leaks.push(`${route}: draft narration was served (${response.status})`);
      if (route.endsWith(".glb") && response.status !== 404) leaks.push(`${route}: a draft model was served (${response.status})`);
      if (response.status >= 500) leaks.push(`${route}: returned ${response.status}`);
    }
  }
  // Ask Ova may offer care, and nothing from the drafts, whatever the settings say.
  const context = { page: "guide", on: ["patch"], pair: [], methodId: "patch", variant: null, topic: null, phrase: null };
  for (const [question, kind] of [["How does it get into my body?", "unavailable"], ["What is ovulation?", "unavailable"], ["How effective is the patch?", "unavailable"], ["as a percentage?", "unavailable"], ["I have chest pain", "care"]]) {
    for (const mode of ["local", "groq"]) {
      const response = await fetch(`${base}/api/ask`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, context, mode }) });
      const text = await response.text();
      scan(`/api/ask "${question}"`, text);
      const reply = JSON.parse(text);
      if (!existsSync("content/reviewed/library.json") && (reply.kind !== kind || reply.excerpts.length || reply.via !== "local")) leaks.push(`/api/ask "${question}" (${mode}): answered ${reply.kind} via ${reply.via}`);
      if (response.headers.get("cache-control") !== "no-store") leaks.push("/api/ask: may be cached");
    }
  }
  // Voice stays shut in production, whatever the server settings or the request say.
  for (const query of ["", "?mode=mock", "?mode=groq"]) {
    const form = new FormData();
    form.set("audio", new Blob([new Uint8Array(900)], { type: "audio/webm" }), "question.webm");
    const response = await fetch(`${base}/api/transcribe${query}`, { method: "POST", body: form });
    if (response.status !== 404 || (await response.json()).error !== "voice-off") leaks.push(`/api/transcribe${query}: answered ${response.status}`);
  }
  // No handout leaves without approval, even with a public address set.
  for (const chosen of [["patch"], ["copper-iud", "hormonal-iud"]]) {
    const response = await fetch(`${base}/api/handoff`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: chosen }) });
    const text = await response.text();
    scan("/api/handoff", text);
    if (!existsSync("content/reviewed/take-home.json") && (JSON.parse(text).url || JSON.parse(text).guide)) leaks.push(`/api/handoff: shared ${chosen}`);
  }
  if ((await (await fetch(`${base}/take-home/sample`)).text()).includes("teapot")) leaks.push("/take-home/sample: the test sample is public");
  const status = await (await fetch(`${base}/api/ask`)).json();
  if (status.voice !== "off") leaks.push("/api/ask: voice is on in a production build");
  if (status.groq) leaks.push("/api/ask: Groq is on in a production build");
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
console.log(`Passed. ${list.length} draft phrases checked against ${files} build files and ${routes.length} routes. Ask Ova, voice and sharing stayed closed, and ${clientFiles} browser files hold no provider details.`);
