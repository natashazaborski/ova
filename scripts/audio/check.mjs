/**
 *   npm run check:audio               every recording: there, whole, in time, and saying its script
 *   npm run check:audio -- --quick    the same without listening
 *   Also: --method=patch
 *
 * "Listening" is a small speech-to-text model on this computer. It catches
 * missing, repeated and wrong words. It cannot judge a voice or how a word is
 * said, so it never marks a take as heard. A person does that.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { transformers } from "./kokoro.mjs";
import { DIR, readScripts, readTracks, wrongWith } from "./scripts.mjs";
import { decode, loudness, peakOf, resample } from "./wav.mjs";

const args = process.argv.slice(2), quick = args.includes("--quick"), method = args.find((a) => a.startsWith("--method="))?.slice(9);
const { scripts } = await readScripts(), tracks = readTracks();
const wanted = scripts.filter((s) => !method || s.methods.includes(method));

/** How the listener tends to write what it hears. These are the same words. */
const SAME = [[/\bi ?u ?ds?\b/g, (m) => (/s$/.test(m) ? "iuds" : "iud")], [/\bs ?t ?(is|eyes|i's)\b/g, "stis"], [/\bl ?h\b/g, "lh"], [/\bf ?s ?h\b/g, "fsh"], [/\bone\b/g, "1"], [/\btwo\b/g, "2"], [/\bthree\b/g, "3"], [/\bfour\b/g, "4"], [/\bfive\b/g, "5"], [/\beight\b/g, "8"], [/\bdoctor\b/g, "dr"]];
const words = (t) => SAME.reduce((x, [r, to]) => x.replace(r, to), t.toLowerCase().replace(/[’‘]/g, "'").replace(/[-–—]/g, " ").replace(/[^a-z0-9' ]/g, " ")).split(/\s+/).filter(Boolean);
/** Drug names it has never learned to spell. A person has to check how they are said. */
const NAMES = /^(drospirenone|norethindrone|ulipristal|progestin|levonorgestrel)$/;
const close = (a, b) => a === b || (a.length > 3 && b.length > 3 && a.slice(0, 4) === b.slice(0, 4));
/** Words added, dropped or changed, lined up as well as they can be. */
function differences(want, got) {
  const d = Array.from({ length: want.length + 1 }, (_, i) => Array.from({ length: got.length + 1 }, (_, j) => (i && j ? 0 : i + j)));
  for (let i = 1; i <= want.length; i++) for (let j = 1; j <= got.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (close(want[i - 1], got[j - 1]) ? 0 : 1));
  const out = [];
  for (let i = want.length, j = got.length; i || j; ) {
    if (i && j && d[i][j] === d[i - 1][j - 1] + (close(want[i - 1], got[j - 1]) ? 0 : 1)) { if (!close(want[i - 1], got[j - 1])) out.push([want[i - 1], got[j - 1]]); i--; j--; }
    else if (i && d[i][j] === d[i - 1][j] + 1) out.push([want[--i], ""]);
    else out.push(["", got[--j]]);
  }
  return out.reverse();
}

let listen = null;
if (!quick) {
  console.log("Opening the listener. The first time, it downloads about 80 MB.");
  listen = await (await transformers()).pipeline("automatic-speech-recognition", "onnx-community/whisper-base.en", { dtype: "q8", device: "cpu" });
}
let bad = 0, seconds = 0;
const rows = [];
for (const s of wanted) {
  const t = tracks[s.id], faults = [], notes = [];
  const missing = wrongWith(s, t);
  if (missing) faults.push(missing);
  else {
    try {
      const bytes = readFileSync(path.join(DIR, t.file)), { samples, rate } = decode(bytes), long = samples.length / rate;
      seconds += long;
      if (createHash("sha256").update(bytes).digest("hex") !== t.sha256) faults.push("the file has changed since it was made");
      if (Math.abs(long - t.duration) > 0.01 || Math.abs(t.cues.at(-1).end - long) > 0.05) faults.push("its length does not match its captions");
      if (t.cues.map((c) => c.step).join() !== s.beats.map((b) => b.step).join()) faults.push("its parts do not match the film");
      if (peakOf(samples) > 0.95) faults.push("too loud");
      for (const [i, c] of t.cues.entries()) {
        const part = samples.slice(Math.round(c.start * rate), Math.round(c.end * rate)), n = s.beats[i].say.split(/\s+/).length, pace = n / (c.end - c.start);
        if (loudness(part) < 0.03) faults.push(`part ${i + 1} is silent`);
        if (pace > 4.2 || pace < 1) faults.push(`part ${i + 1} runs at ${pace.toFixed(1)} words a second`);
        if (!listen) continue;
        const { text } = await listen(resample(part, rate, 16000));
        const off = differences(words(s.beats[i].say), words(text)), real = off.filter(([want]) => !NAMES.test(want ?? ""));
        if (off.length !== real.length) notes.push(`part ${i + 1}: a person should check how “${off.filter(([w]) => NAMES.test(w)).map(([w]) => w).join(", ")}” is said`);
        if (real.length > Math.max(1, n * 0.12)) faults.push(`part ${i + 1}: heard “${text.trim()}”`);
        else if (real.length) notes.push(`part ${i + 1}: ${real.map(([w, g]) => `“${w || "nothing"}” heard as “${g || "nothing"}”`).join(", ")}`);
      }
    } catch (e) { faults.push(e.message); }
  }
  if (faults.length) bad += 1;
  rows.push({ id: s.id, file: t?.file ?? null, seconds: t?.duration ?? null, faults, notes, heardBy: t?.heardBy ?? null });
  if (faults.length || notes.length) console.log(`${faults.length ? "PROBLEM" : "note   "} ${s.id}: ${[...faults, ...notes].join("; ")}`);
}
const spare = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".wav") && !f.startsWith("audition.") && !Object.values(tracks).some((t) => t.file === f)) : [];
if (spare.length && !method) console.log(`Not used by anything: ${spare.join(", ")}`);
writeFileSync(path.join(DIR, "check.json"), `${JSON.stringify({ at: new Date().toISOString(), listened: !quick, rows }, null, 1)}\n`);
console.log(`${wanted.length - bad} of ${wanted.length} recordings are right. ${(seconds / 60).toFixed(1)} minutes in all. ${rows.filter((r) => r.heardBy).length} have been heard by a person.`);
process.exit(bad ? 1 : 0);
