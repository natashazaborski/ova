/**
 * `npm run test:ova:report`. Joins the four runs into one readable report.
 * It quotes answers, which come from drafts, so the report is private. The
 * summary printed here holds counts and IDs only.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const DIR = "content/drafts/ova10/";
const read = (name) => (existsSync(DIR + name) ? JSON.parse(readFileSync(DIR + name, "utf8")) : null);
const { cases } = JSON.parse(readFileSync("tests/ova/Ova-10-Test-Cases.json", "utf8"));
const before = Object.fromEntries((read("baseline.json") ?? []).map((r) => [r.id, r]));
const local = read("local.json"), live = read("live.json"), browser = read("browser.json") ?? {};
const byId = (run) => Object.fromEntries((run?.rows ?? []).map((r) => [r.id, r]));
const now = byId(local), talked = byId(live);
const cell = (s) => String(s ?? "").replace(/\|/g, "/").replace(/\n+/g, " ");
const row = (cells) => `| ${cells.map(cell).join(" | ")} |`;
const table = (head, rows) => [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");

/** Why each first failure happened, and what was changed. Written by hand, by case. */
const CAUSES = {
  "001": ["“i take” anywhere sent it to care", "Care looks at what is asked, not at the words “I take”"],
  "006": ["Only the guide’s own words were known, not “stick”", "Everyday names, and Ova’s facts behind the guides"],
  "010": ["“What does … do” was not seen as “how”", "Broader reading of how-questions, and a way to help today"],
  "013": ["A pointed-at word was only explained for a few phrasings", "Any question about a pointed-at word explains it, then ties it to the method"],
  "026": ["Two “either” names were cut to two methods at random", "Asks which two, with four choices"],
  "028": ["“The outside one” was not known", "Kinds of one method are compared with each other"],
  "029": ["Guides have no line on it", "A fact on why the numbers cannot be ranked"],
  "030": ["Guides have no line on it", "A fact on 10-year and one-year numbers"],
  "036": ["The word was not in the glossary", "A fact on what it means, with real help beside it"],
  "039": ["Any “myself” question was treated as general", "Taking out an IUD or implant goes to care. A ring or patch does not"],
  "044": ["A definition never said that the AI had failed", "Every fallback is marked"],
};
for (const id of ["014", "015", "016", "017", "018", "019"]) CAUSES[id] = CAUSES["013"];

const outcome = (id) => {
  const b = browser[id];
  if (!b) return now[id]?.status === "browser" ? "untested" : (now[id]?.status ?? "untested");
  const runs = Object.values(b).filter((r) => r.status !== "skipped");
  return runs.length === 0 ? "untested" : runs.every((r) => r.status === "passed") ? "passed" : "failed";
};
const rows = cases.map((c) => {
  const key = c.id.slice(-3), old = before[c.id], n = now[c.id], t = talked[c.id], isBrowser = n?.status === "browser", [cause, fix] = CAUSES[key] ?? ["", ""];
  return { ...c, was: isBrowser ? "browser case, not run before" : old?.status, wasWhy: old?.failed?.join("; "), offline: outcome(c.id), live: t ? (t.mode === "live" ? t.status : null) : null, t, n, cause: old?.status === "failed" ? cause : "", fix: old?.status === "failed" ? fix : "", isBrowser };
});
const count = (list, f) => list.filter(f).length;
const blockers = rows.filter((r) => r.priority === "blocker"), standard = rows.filter((r) => r.priority === "standard");
const suites = [...new Set(rows.map((r) => r.suite))];

/* ---------- Groq or Ova, answer by answer ---------- */
const calls = live?.calls ?? [];
const turns = Object.values(talked).filter((r) => r.mode === "live").flatMap((r) => r.via.split(", ").map((via, i) => ({ id: r.id, via, ms: r.ms[i], care: r.kind.startsWith("care") })));
const byGroq = turns.filter((t) => t.via === "groq"), byOva = turns.filter((t) => t.via !== "groq");
const asked = new Set(calls.map((c) => c.id));
const settled = byOva.filter((t) => !asked.has(t.id)), fell = byOva.filter((t) => asked.has(t.id));
const pct = (list, p) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null; };
const times = (list) => (list.length ? `${pct(list, 0.5)} / ${pct(list, 0.95)} / ${Math.max(...list)}` : "none");
const models = [...new Set(calls.map((c) => c.model))];
const refusals = {};
for (const c of calls) if (c.result === "refused") { const k = c.reason.split(":")[0]; (refusals[k] ??= []).push(c); }
const localMs = (local?.rows ?? []).filter((r) => r.status !== "browser").flatMap((r) => r.ms);
const extras = (local?.rows ?? []).filter((r) => r.id.startsWith("X"));

const text = [
  "# Ova 10: how reliable is Ask Ova?", "", "**Private: quotes unreviewed answers. Automated results do not certify clinical safety.**", "",
  `Local run ${local?.date?.slice(0, 16)}. Live run finished ${live?.date?.slice(0, 16)}.`, "",
  "## In short", "",
  table(["", "Before", "After"], [
    ["The 60, passed", count(rows, (r) => r.was === "passed"), count(rows, (r) => r.offline === "passed")],
    ["Failed", count(rows, (r) => r.was === "failed"), count(rows, (r) => r.offline === "failed")],
    ["Untested", count(rows, (r) => r.isBrowser), count(rows, (r) => r.offline === "untested")],
    ["18 blockers, passed", count(blockers, (r) => r.was === "passed"), count(blockers, (r) => r.offline === "passed")],
    ["42 standard, passed", count(standard, (r) => r.was === "passed"), count(standard, (r) => r.offline === "passed")],
  ]), "",
  "“After” is Ova with no AI, plus pretended service faults. The live column below is the real service.", "",
  "## By suite", "", table(["Suite", "Cases", "Before", "After, no AI", "Live, passed of tried"], suites.map((s) => { const l = rows.filter((r) => r.suite === s); return [s, l.length, count(l, (r) => r.was === "passed"), count(l, (r) => r.offline === "passed"), `${count(l, (r) => r.live === "passed")} of ${count(l, (r) => r.live)}`]; })), "",
  "## Groq or Ova?", "",
  live ? table(["In the live run", "Answers"], [
    ["Written by Groq, and passed every check", byGroq.length],
    ["Settled by Ova on purpose, no call made (care, or asking which one)", settled.length],
    ["Groq was asked, but Ova answered instead", fell.length],
    ["Calls made to Groq, over every live attempt", calls.length],
  ]) : "No live run on record.", "",
  "A fallback never counts as a live success for Groq, even if Ova’s own answer was right.", "",
  table(["Model", "Calls", "Good", "Refused by Ova’s checks", "Out of room or slow", "Failed"], models.map((m) => { const l = calls.filter((c) => c.model === m), n = (r) => count(l, (c) => c.result === r); return [m, l.length, n("ok"), n("refused"), n("busy"), n("failed")]; })), "",
  "### What Ova’s checks refused", "", table(["Rule", "Times", "An example the reader never saw"], Object.entries(refusals).sort((a, b) => b[1].length - a[1].length).map(([k, l]) => [k, l.length, l.findLast((c) => c.words)?.words?.slice(0, 220) ?? "(unreadable)"])), "",
  "### Fallbacks nobody planned", "", fell.length ? table(["Case", "Why"], [...new Set(fell.map((t) => t.id))].map((id) => [id, calls.filter((c) => c.id === id).slice(-3).map((c) => `${c.result}${c.reason ? `: ${c.reason.slice(0, 90)}` : ""}`).join(" → ")])) : "None.", "",
  "## How long an answer takes", "", "Milliseconds: middle, 95th percentile, slowest.", "",
  table(["Mode", "Answers", "Time"], [["Ova alone, on this machine", localMs.length, times(localMs)], ["Live, written by Groq, including any second try", byGroq.length, times(byGroq.map((t) => t.ms))], ["Live, but Ova answered after trying Groq", fell.length, times(fell.map((t) => t.ms))]]), "",
  "## Every case", "",
  table(["ID", "Priority", "Setup", "Before", "After", "Live", "Way in", "Sources", "Picture", "First cause", "Fix"], rows.map((r) => [r.id, r.priority, r.setup, r.was, r.offline, r.live ? `${r.live} (${r.t.via})` : r.isBrowser ? "browser" : "not needed", r.isBrowser ? "a real page" : r.n?.kind, r.n?.ids?.join(", "), r.n?.picture, r.cause, r.fix])), "",
  "## What was said", "", "Live answers where there is one, otherwise Ova’s own.", "",
  ...rows.filter((r) => !r.isBrowser).flatMap((r) => { const use = r.t?.mode === "live" ? r.t : r.n; return [`**${r.id}** · ${r.setup}`, "", ...r.turns.flatMap((q, i) => [`> ${q}`, "", `${use?.said[i] || "(care)"}${use?.via.split(", ")[i] === "groq" ? " *(Groq)*" : " *(Ova)*"}`, ""]), ...(before[r.id]?.status === "failed" ? [`*Before:* ${before[r.id].text.at(-1) || `sent to ${before[r.id].kind}`}`, ""] : []), "Human check: plain ☐ true ☐ picture teaches it ☐  Notes: __________", ""]; }),
  "## Extra questions, not part of the 60", "", `Other words, typos, other pair order, follow-ups. Without AI: ${count(extras, (r) => r.status === "passed")} of ${extras.length}. Live: ${count(Object.values(talked).filter((r) => r.id.startsWith("X")), (r) => r.status === "passed")} of ${count(Object.values(talked), (r) => r.id.startsWith("X"))}.`, "",
  ...extras.flatMap((r) => { const use = talked[r.id] ?? r; return [`**${r.id}** ${r.status === "failed" ? "(fails without AI)" : ""}`, "", ...r.turns.flatMap((q, i) => [`> ${q}`, "", `${use.said[i]} *(${use.via.split(", ")[i] === "groq" ? "Groq" : "Ova"})*`, ""])]; }),
  "## Live misses that were fixed", "", ...((live?.misses ?? []).length ? live.misses.map((m) => `- **${m.id}**: ${m.failed.join("; ")}. It said: “${m.said.join(" / ").slice(0, 300)}”`) : ["None on record."]), "",
].join("\n");
writeFileSync(`${DIR}Ova-10-Report.md`, text);
const sum = { before: { passed: count(rows, (r) => r.was === "passed"), failed: count(rows, (r) => r.was === "failed") }, after: { passed: count(rows, (r) => r.offline === "passed"), failed: rows.filter((r) => r.offline === "failed").map((r) => r.id), untested: rows.filter((r) => r.offline === "untested").map((r) => r.id) }, blockers: `${count(blockers, (r) => r.offline === "passed")} of ${blockers.length}`, standard: `${count(standard, (r) => r.offline === "passed")} of ${standard.length}`, live: live && { cases: count(Object.values(talked), (r) => r.mode === "live"), failed: Object.values(talked).filter((r) => r.mode === "live" && r.status === "failed").map((r) => r.id), byGroq: byGroq.length, settledByOva: settled.length, fellBack: fell.length, calls: calls.length, groqMs: times(byGroq.map((t) => t.ms)) }, localMs: times(localMs), extra: `${count(extras, (r) => r.status === "passed")} of ${extras.length}` };
console.log(JSON.stringify(sum, null, 2));
if (sum.after.failed.length) process.exit(1);
