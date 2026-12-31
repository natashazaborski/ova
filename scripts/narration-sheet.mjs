/**
 * Writes a private reading sheet, for a person who wants to record a script or
 * follow along while listening. The scripts are draft wording, so the sheet
 * goes in content/drafts/audio, which Git ignores.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { DIR, hash, readScripts, readTracks, wrongWith } from "./audio/scripts.mjs";

const { scripts, version } = await readScripts(), tracks = readTracks();
mkdirSync(DIR, { recursive: true });
writeFileSync(`${DIR}/reading-sheet.md`, ["# Narration reading sheet", "", `Script version ${version}. Private draft. Not clinically reviewed.`, "", "Listen for: I-U-D, L-H and F-S-H as letters, S-T-I as letters, and the drug names. Tick a take only after hearing all of it.", "", ...scripts.flatMap((s) => [`## ${s.title}`, "", `☐ Heard by ____________ on ____________ · File: \`${tracks[s.id]?.file ?? "not made yet"}\` · Script hash: \`${hash(s.beats.map((b) => b.say))}\``, "", ...s.beats.map((b) => `- **${b.step}:** ${b.say}`), ""])].join("\n"));
const late = scripts.filter((s) => wrongWith(s, tracks[s.id])), unheard = scripts.filter((s) => !late.includes(s) && !tracks[s.id].heardBy);
console.log(`${scripts.length - late.length} of ${scripts.length} recordings match their script. ${unheard.length} have not been heard by a person.`);
for (const s of late) console.log(`${wrongWith(s, tracks[s.id]).padEnd(16)} ${s.id}`);
process.exit(0);
