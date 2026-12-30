/**
 * Lists every recording the player is waiting for, and writes a private
 * reading sheet for the narrator. The scripts are draft wording, so the sheet
 * goes in content/drafts/audio, which Git ignores.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const plain = JSON.parse(readFileSync("content/drafts/Ova-Plain-English.v1.json", "utf8"));
const library = JSON.parse(readFileSync("content/drafts/Ova-Content-Draft.json", "utf8"));
const DIR = "content/drafts/audio", TRACKS = `${DIR}/tracks.json`;
const hash = (lines) => createHash("sha256").update(lines.join("\n")).digest("hex");
const file = (id) => `${id.replace("|", "--")}.mp3`;

const scripts = Object.entries(plain.captions.entries).map(([id, e]) => ({ id, title: e.title, beats: Object.entries(e.steps).map(([step, s]) => [step, s.caption]) }));
/* Comparisons: the three written ones, then every pair built from fragments. Same rules as src/lib/content/pairs.ts. */
const { fragments, same, lead, scripts: written, recap } = plain.compare;
const order = library.methods.toSorted((a, b) => a.order - b.order).map((m) => m.id).filter((id) => fragments[id]);
const TOPICS = ["routine", "procedure", "periods", "hormones"];
order.forEach((a, i) => order.slice(i + 1).forEach((b) => {
  const id = written[`${b}|${a}`] ? `${b}|${a}` : `${a}|${b}`, title = `${plain.guides[a].title} and ${plain.guides[b].title}`;
  if (written[id]) return scripts.push({ id, title, beats: written[id].beats.map((x) => [x.id, x.say]) });
  const covered = TOPICS.filter((t) => t !== "procedure" || fragments[a][t].key !== "none" || fragments[b][t].key !== "none");
  scripts.push({ id, title, beats: [...covered.map((t) => [t, `${lead[t]} ${(fragments[a][t].key === fragments[b][t].key && same[t][fragments[a][t].key]) || `${fragments[a][t].say} ${fragments[b][t].say}`}`]), ["recap", recap]] });
}));

const tracks = existsSync(TRACKS) ? JSON.parse(readFileSync(TRACKS, "utf8")).tracks : {};
const status = scripts.map((s) => {
  const t = tracks[s.id], want = hash(s.beats.map((b) => b[1]));
  return { ...s, want, state: !t ? "missing" : !existsSync(`${DIR}/${t.file}`) ? "file not found" : t.script !== want ? "script changed" : !t.heardBy ? "not listened to" : "ready" };
});
mkdirSync(DIR, { recursive: true });
writeFileSync(`${DIR}/reading-sheet.md`, ["# Narration reading sheet", "", `Script version ${plain.version}. Private draft. Not clinically reviewed.`, "", "One warm adult voice, Canadian English. Talk to one friend. Use the contractions. Pause after each part. Say I-U-D, L-H and F-S-H as letters, and STI as S-T-I. No music.", "", ...status.flatMap((s) => [`## ${s.title}`, "", `File: \`${file(s.id)}\` · Script hash: \`${s.want}\``, "", ...s.beats.map(([step, say]) => `- **${step}:** ${say}`), ""])].join("\n"));
const missing = status.filter((s) => s.state !== "ready");
console.log(`${status.length - missing.length} of ${status.length} recordings ready.`);
for (const s of missing) console.log(`${s.state.padEnd(16)} ${file(s.id)}`);
