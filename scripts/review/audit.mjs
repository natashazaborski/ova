/**
 * Clinical review audit: `npm run content:audit`.
 *
 *   npm run content:audit               compare with the baseline and write the reports
 *   npm run content:audit -- --accept   make this run the new baseline (the old one is kept)
 *
 * It changes no guide, caption or drawing, and it approves nothing. All output
 * quotes drafts, so it goes in content/drafts/review, which Git ignores. What
 * is printed here is counts and IDs.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { approvalOf, assignIds, basis, compareRuns, fingerprint, fromCsv, isQuiet } from "./engine.mjs";
import { inventory } from "./inventory.mjs";
import { openApp } from "./load.mjs";
import { writeReports } from "./reports.mjs";

const OUT = "content/drafts/review";
const file = (name) => path.join(OUT, name);
const read = (name, otherwise) => (existsSync(file(name)) ? JSON.parse(readFileSync(file(name), "utf8")) : otherwise);
const write = (name, data) => writeFileSync(file(name), JSON.stringify(data, null, 1) + "\n");
mkdirSync(path.join(OUT, "history"), { recursive: true });

const app = await openApp();
const found = await inventory(app);
await app.close();
const register = existsSync(file("evidence.mjs")) ? await import(pathToFileURL(path.resolve(file("evidence.mjs")))) : { SOURCES: {}, RULES: [], OMISSIONS: [], VISUALS: [] };

const { items, ledger } = assignIds(found.raw, read("ledger.json", {}));
const sources = Object.fromEntries(Object.entries(register.SOURCES).map(([k, s]) => [k, fingerprint({ url: s.url, date: s.date })]));

/* ---------- Evidence: the first finding that fits a line decides it ---------- */
const CHECKED = new Set(["claim", "glossary", "plain", "caption", "comparison"]);
for (const item of items) {
  if (!CHECKED.has(item.kind) || item.type === "citation" || item.type === "text description") continue;
  if (item.figure) {
    const { apart, backed } = item.figure;
    item.evidence = apart.length ? "conflicting" : backed ? "supported" : "unverified";
    item.finding = { id: "figure", refs: [], pr: 1, note: apart.length ? `A published source gives another figure (${apart.join("; ")}). See Effectiveness-Decisions.md.` : "The same figure is in a published source. See Effectiveness-Decisions.md.", ask: apart.length ? "Which figure should Ova show in Canada?" : undefined };
    item.sources = [];
    continue;
  }
  const own = item.factSources;
  if (own) {
    item.evidence = own.every((s) => s.key in sources) && own.length ? "supported" : "unverified";
    item.sources = own.map((s) => s.key);
    item.finding = { id: "fact", refs: own.map((s) => [s.key, s.at, s.says]), pr: 1, note: "Written from this source for Ask Ova." };
    continue;
  }
  const rule = register.RULES.find(([, methods, pattern, , , more]) => (methods === "*" || methods.includes(item.method)) && pattern.test(item.text) && (!more?.only || more.only.test(item.text)));
  if (!rule) {
    item.evidence = "unverified";
    continue;
  }
  const [id, , , evidence, refs, more = {}] = rule;
  const list = typeof refs === "function" ? refs(item.method) : refs;
  item.evidence = list.length ? evidence : "unverified";
  item.sources = [...new Set(list.map(([k]) => k))];
  item.finding = { id, refs: list, ...more };
  for (const [k] of list) if (!(k in register.SOURCES)) throw new Error(`Finding ${id} names an unknown source, ${k}`);
}

/* ---------- Decisions belong to people. They are carried, never made here. ---------- */
const decisions = read("decisions.json", {});
const byId = new Map(items.map((i) => [i.id, i]));
for (const item of items) if (item.kind !== "layout") item.approval = approvalOf(item, byId, decisions, sources);
const notes = {};
if (existsSync(file("Claims.csv"))) {
  const [head, ...rows] = fromCsv(readFileSync(file("Claims.csv"), "utf8"));
  const col = (n) => head.indexOf(n);
  for (const r of rows) {
    const kept = { decision: r[col("reviewer_decision")] ?? "", by: r[col("reviewer_name")] ?? "", date: r[col("review_date")] ?? "", notes: r[col("reviewer_notes")] ?? "" };
    if (Object.values(kept).some(Boolean)) notes[r[col("id")]] = kept;
  }
}

const baseline = read("baseline.json", null);
const slim = items.map(({ id, kind, method, text, loc, fp, uses, sources: s }) => ({ id, kind, method, text, loc, fp, uses, ...(s ? { sources: s } : {}) }));
const now = { date: new Date().toISOString().slice(0, 10), count: found.count, sources, items: slim };
const changes = baseline ? compareRuns(baseline, items, sources) : null;
if (baseline && process.argv.includes("--accept") && !isQuiet(changes)) {
  let n = 1;
  while (existsSync(file(`history/baseline-${n}.json`))) n++;
  write(`history/baseline-${n}.json`, baseline);
  write("baseline.json", now);
}
if (!baseline) write("baseline.json", now);
write("ledger.json", ledger);
if (!existsSync(file("decisions.json"))) write("decisions.json", {});

const report = { items, byId, register, changes, baseline: baseline ?? now, first: !baseline, gaps: found.gaps, count: found.count, notes, library: found.library, basisOf: (i) => basis(i, byId, sources) };
const totals = await writeReports(report, OUT);
write("audit.json", { date: now.date, totals, gaps: found.gaps, changes });
console.log(JSON.stringify({ ...totals, untraced: found.gaps.length, sinceBaseline: changes ? Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v.length])) : "this run is the baseline" }, null, 2));
if (found.gaps.length) console.log(found.gaps.join("\n"));
