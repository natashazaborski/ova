/**
 * Makes the narration on this computer and saves it as finished recordings.
 *
 *   npm run generate:audio                        everything missing or changed
 *   npm run generate:audio -- --method=patch      one method: its films, not its comparisons
 *   npm run generate:audio -- --pair=patch,ring   one comparison
 *   npm run generate:audio -- --audition          the patch in both voices, at two speeds
 *   Also: --voice=af_bella, --force, --list
 *
 * Takes go in content/drafts/audio, which Git ignores and production never
 * serves. A changed caption retires its take, and only that one is made again.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statfsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DTYPE, MODEL, openVoice, RATE, RECIPE, SPEED, spoken, VOICES } from "./kokoro.mjs";
import { DIR, hash, readScripts, readTracks, slug, TRACKS, wrongWith } from "./scripts.mjs";
import { decode, encode, join, level, quiet, trim } from "./wav.mjs";

const args = new Map(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, "").split("="); return [k, v.join("=") || true]; }));
const KNOWN = ["method", "pair", "voice", "audition", "force", "list"];
const odd = [...args.keys()].filter((k) => !KNOWN.includes(k));
if (odd.length) stop(`Unknown option: --${odd.join(", --")}. Use ${KNOWN.map((k) => `--${k}`).join(", ")}.`);
if (args.has("voice") && !VOICES.includes(args.get("voice"))) stop(`The voices are ${VOICES.join(" and ")}.`);
function stop(message) { console.error(message); process.exit(1); }

/** A breath before the first word, between thoughts, and after the last. */
const BEFORE = 0.25, BETWEEN = 0.6, AFTER = 0.7;

const { scripts, version } = await readScripts();
const tracks = readTracks();
const method = args.get("method"), pair = typeof args.get("pair") === "string" ? args.get("pair").split(",") : null;
if (method && !scripts.some((s) => s.kind !== "comparison" && s.methods[0] === method)) stop(`There is no method called "${method}". Try ${[...new Set(scripts.filter((s) => s.kind !== "comparison").map((s) => s.methods[0]))].join(", ")}.`);
const chosen = scripts.filter((s) => (method ? s.kind !== "comparison" && s.methods[0] === method : pair ? s.kind === "comparison" && pair.every((m) => s.methods.includes(m)) : args.has("audition") ? s.id === "patch" : true));
if (!chosen.length) stop("Nothing matches that.");

/** A take is reused only if its words, voice, speed and recipe are all the same. */
const voiceFor = (s) => (args.has("voice") ? args.get("voice") : tracks[s.id]?.voice ?? VOICES[0]);
const revision = (s, voice, speed = SPEED) => createHash("sha256").update(JSON.stringify([s.beats.map((b) => [b.step, spoken(b.say)]), voice, speed, RECIPE, MODEL, DTYPE])).digest("hex").slice(0, 10);
const stale = (s) => wrongWith(s, tracks[s.id]) ?? (tracks[s.id].revision !== revision(s, voiceFor(s)) ? "voice or recipe changed" : null);
const todo = args.has("audition") ? [] : chosen.map((s) => ({ s, why: args.has("force") ? "asked for" : stale(s) })).filter((x) => x.why);
if (args.has("list")) {
  for (const { s, why } of todo) console.log(`${why.padEnd(24)} ${s.id}`);
  console.log(`${chosen.length - todo.length} of ${chosen.length} ready.`);
  process.exit(0);
}
if (!todo.length && !args.has("audition")) { console.log(`All ${chosen.length} recordings are up to date.`); process.exit(0); }
mkdirSync(DIR, { recursive: true });
const room = statfsSync(DIR);
if (room.bavail * room.bsize < 600e6) stop("Less than 600 MB of disk space is left. Free some first, so no recording is cut short.");

console.log("Opening the voice. The first time, it downloads about 90 MB.");
const voice = await openVoice();
/** Many comparisons share a line, so it is spoken once. */
const said = new Map();
async function speak(text, name, speed) {
  const key = `${name}|${speed}|${text}`;
  if (!said.has(key)) said.set(key, level(trim(await voice.say(text, name, speed), RATE)));
  return said.get(key);
}
async function take(script, name, speed = SPEED) {
  const parts = [quiet(BEFORE, RATE)], cues = [];
  let at = BEFORE, from = 0;
  for (const [i, b] of script.beats.entries()) {
    const words = await speak(b.say, name, speed), rest = i === script.beats.length - 1 ? AFTER : BETWEEN;
    parts.push(words, quiet(rest, RATE));
    const spoken = at + words.length / RATE;
    at = spoken + rest;
    // Each part owns the pause after it, so the picture never jumps ahead of the voice.
    cues.push({ step: b.step, start: round(from), end: round(at) });
    from = at;
  }
  const samples = join(parts);
  return { bytes: encode(samples, RATE), duration: samples.length / RATE, cues };
}
const round = (n) => Math.round(n * 1000) / 1000;
/** Windows will not replace a file while the site is reading it, so it tries again for a moment. */
function put(from, to) {
  for (let tries = 0; ; tries++) {
    try { return renameSync(from, to); } catch (e) {
      if (tries > 40 || !["EPERM", "EBUSY", "EACCES"].includes(e.code)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    }
  }
}
/** Whole files only: written beside, checked, then moved into place. */
function save(file, bytes) {
  decode(bytes);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.part`, bytes);
  put(`${file}.part`, file);
}
const keep = () => {
  const order = scripts.map((s) => s.id).filter((id) => tracks[id]);
  const text = JSON.stringify({ schemaVersion: 2, scriptVersion: version, tracks: Object.fromEntries(order.map((id) => [id, tracks[id]])) }, null, 2);
  writeFileSync(`${TRACKS}.part`, `${text}\n`);
  put(`${TRACKS}.part`, TRACKS);
};

if (args.has("audition")) {
  for (const name of VOICES) for (const speed of [SPEED, 1]) {
    const file = `audition.patch.${name.replace("_", "-")}.${speed === 1 ? "normal" : "096"}.wav`, t = await take(chosen[0], name, speed);
    save(path.join(DIR, file), t.bytes);
    console.log(`${file}  ${t.duration.toFixed(1)} s  ${path.join(DIR, file)}`);
  }
  process.exit(0);
}

let done = 0;
for (const { s, why } of todo) {
  const name = voiceFor(s), began = Date.now(), t = await take(s, name), rev = revision(s, name);
  const file = `${slug(s.id)}.${name.replace("_", "-")}.${rev}.wav`;
  save(path.join(DIR, file), t.bytes);
  tracks[s.id] = {
    file, narrator: `Kokoro 82M, ${name} (computer-made voice)`, permission: "Kokoro-82M weights, Apache License 2.0. Made on this computer. No person was recorded or copied.",
    voice: name, speed: SPEED, model: `${MODEL} ${DTYPE}`, language: "en", revision: rev, duration: round(t.duration), sha256: createHash("sha256").update(t.bytes).digest("hex"),
    // Only a person can fill these in, after listening to this exact take.
    heardBy: null, heardAt: null, script: hash(s.beats.map((b) => b.say)), cues: t.cues,
  };
  keep();
  // The take this one replaces.
  for (const f of readdirSync(DIR)) if (f.startsWith(`${slug(s.id)}.af-`) && f.endsWith(".wav") && f !== file) rmSync(path.join(DIR, f), { force: true, maxRetries: 20, retryDelay: 250 });
  console.log(`${String(++done).padStart(2)} of ${todo.length}  ${s.id.padEnd(30)} ${t.duration.toFixed(1)} s, took ${((Date.now() - began) / 1000).toFixed(0)} s (${why})`);
}
for (const id of Object.keys(tracks)) if (!scripts.some((s) => s.id === id)) { rmSync(path.join(DIR, tracks[id].file), { force: true }); delete tracks[id]; }
keep();
console.log(`${done} recordings saved. Now run: npm run check:audio`);
if (!existsSync(TRACKS)) stop("tracks.json was not written.");
process.exit(0);
