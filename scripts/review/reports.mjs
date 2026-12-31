/** Writes the reviewer's files. Every line comes from the audit. Nothing here decides anything. */
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { dependents, EVIDENCE, toCsv } from "./engine.mjs";

const CHECKED = ["claim", "glossary", "plain", "caption", "comparison"];
const row = (cells) => `| ${cells.map((c) => String(c ?? "").replace(/\n+/g, " ").replace(/\|/g, "/")).join(" | ")} |`;
const table = (head, rows) => [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const NAMES = { "combined-pill": "Combined pill", patch: "Patch", ring: "Ring", "mini-pill": "Mini pill", shot: "Shot", implant: "Implant", "hormonal-iud": "Hormonal IUD", "copper-iud": "Copper IUD", condoms: "Condoms", emergency: "Emergency contraception", permanent: "Tubal surgery", cycle: "Cycle", shared: "Shared safety notes", glossary: "Glossary", comparison: "Comparisons", anatomy: "Anatomy model" };

export async function writeReports({ items, byId, register, changes, baseline, first, gaps, count, notes, library, basisOf }, out) {
  const { SOURCES, RULES, OMISSIONS, VISUALS } = register;
  const cite = ([key, at]) => `[${SOURCES[key].title}](${SOURCES[key].url})${SOURCES[key].date ? ` (${SOURCES[key].date})` : ""}, ${at}`;
  const claims = items.filter((i) => CHECKED.includes(i.kind));
  const citations = claims.filter((i) => i.type === "citation"), alts = claims.filter((i) => i.type === "text description");
  const checkable = claims.filter((i) => i.type !== "citation" && i.type !== "text description");
  const tally = (list) => Object.fromEntries(EVIDENCE.map((e) => [e, list.filter((i) => i.evidence === e).length]));
  const approvals = {};
  for (const i of claims) approvals[i.approval] = (approvals[i.approval] ?? 0) + 1;
  const surfaces = (id) => dependents(items, [id]).map((d) => byId.get(d));
  const uses = new Map();
  const where = (i) => {
    if (uses.has(i.id)) return uses.get(i.id);
    const s = surfaces(i.id), kinds = {};
    for (const d of s) {
      const k = d.id.split(".")[0];
      (kinds[k] ??= []).push(d.id);
    }
    const text = Object.entries(kinds).map(([k, l]) => (l.length > 4 ? `${k} (${l.length})` : l.join("; "))).join("; ");
    uses.set(i.id, text);
    return text;
  };
  const write = (name, text) => writeFileSync(path.join(out, name), text);
  const private_ = "**Private: quotes draft wording. Not approved, not for publication.**";

  /* ---------- 2. Claims.csv ---------- */
  const order = { conflicting: 0, partial: 1, unverified: 2, supported: 3 };
  const head = ["id", "priority", "evidence_status", "finding_id", "method", "variant", "type", "draft_excerpt", "location", "what_the_sources_say", "source_urls", "finding", "evidence_still_needed", "current_wording_to_change", "suggested_revision", "why", "question_for_reviewer", "used_in", "version", "approval_basis", "approval_status", "reviewer_decision", "reviewer_name", "review_date", "reviewer_notes"];
  const priority = (i) => i.finding?.pr ?? (["risk", "eligibility", "safety"].includes(i.type) ? 1 : i.type === "statistic" ? 2 : 3);
  const need = (i) => i.type === "citation" ? "The citation itself: does it exist, and does it support the lines above it?" : i.evidence === "supported" ? "" : i.finding?.need ?? (i.finding ? (i.finding.note ? "See finding" : "") : "No source has been checked for this line yet");
  const sorted = [...claims].sort((a, b) => priority(a) - priority(b) || (order[a.evidence] ?? 4) - (order[b.evidence] ?? 4) || a.id.localeCompare(b.id));
  write("Claims.csv", toCsv([head, ...sorted.map((i) => {
    const f = i.finding, n = notes[i.id] ?? {};
    // A correction belongs to the line it quotes, not to every line the finding touches.
    const mine = f?.was && RULES.find((r) => r[0] === f.id) && suggestionTarget(f, items)?.id === i.id;
    return [i.id, priority(i), i.type === "citation" ? "citation" : i.type === "text description" ? "see Visual-Review.md" : i.evidence, f?.id, i.method, i.variant, i.type, i.text, i.loc, f?.refs.map(([k, at, says]) => `${SOURCES[k].title}, ${at}: ${says}`).join(" / "), [...new Set(f?.refs.map(([k]) => SOURCES[k].url))].join(" "), f?.note, need(i), mine ? f.was : "", mine ? f.to ?? "(no wording proposed)" : "", mine ? f.why : "", f?.ask, where(i), i.fp, basisOf(i), i.approval, n.decision, n.by, n.date, n.notes];
  })]));

  /* ---------- Corrections ---------- */
  const corrections = RULES.filter((r) => r[5]?.was).map((r) => ({ id: r[0], evidence: r[3], refs: r[4], ...r[5], item: suggestionTarget({ id: r[0], ...r[5] }, items) }));
  write("Proposed-Corrections.md", [
    "# Proposed corrections", "", private_, "",
    `Written for: Keea, and the clinician or pharmacist who reviews Ova. ${corrections.length} suggestions. **None has been made.** The guides, films and drawings are as they were.`, "",
    ...corrections.sort((a, b) => a.pr - b.pr).flatMap((c) => {
      const refs = typeof c.refs === "function" ? c.refs(c.item?.method) : c.refs;
      return [`## ${c.id} · ${NAMES[c.item?.method] ?? "Shared"} · priority ${c.pr}`, "", `**Now:** ${c.was}`, "", `**Suggested:** ${c.to ?? "No wording suggested. A decision is needed first."}`, "", ...(c.why ? [`**Why:** ${c.why}`, ""] : []), ...(c.note ? [`**Finding (${c.evidence}):** ${c.note}`, ""] : []), "**Sources read:**", ...refs.map((r) => `- ${cite(r)}. ${r[2]}.`), "", ...(c.ask ? [`**Question:** ${c.ask}`, ""] : []), `**Line:** \`${c.item?.id ?? "not found"}\``, "", `**Also used in:** ${c.item ? where(c.item) || "nowhere else" : "-"}`, "", "**Decision:** ☐ accept ☐ change ☐ keep as is  Reviewer and date: ______________________", ""];
    }),
  ].join("\n"));

  /* ---------- 1. Review-Summary.md ---------- */
  const methods = [...library.methods.map((m) => m.id), "cycle", "shared", "glossary", "comparison"];
  const conflicts = RULES.filter((r) => r[3] === "conflicting");
  const topFive = ["E46", "E40", "E120", "E122", "E126"].map((id) => RULES.find((r) => r[0] === id)).filter(Boolean);
  const got = tally(checkable), checked = checkable.length - got.unverified;
  write("Review-Summary.md", [
    "# Ova clinical review summary", "", private_, "",
    "Written for: the clinician or pharmacist who will review Ova, and Natasha and Keea.", "",
    `**No line is approved.** ${approvals.approved ?? 0} of ${claims.length} lines have a recorded human approval. The person who gathered this evidence is not a clinician.`, "",
    "## Decide these first", "",
    ...topFive.map((r, n) => `${n + 1}. **${cap(titleOf(r))}** (${r[0]}). ${r[5].note} ${r[5].ask ?? ""}`), "",
    "Suggested wording for each is in [Proposed-Corrections.md](Proposed-Corrections.md). To review one topic from start to finish, begin with [IUD-Review.md](IUD-Review.md).", "",
    "## Evidence status", "",
    `${checked} of ${checkable.length} checkable lines were compared with a published source. That is evidence, not approval.`, "",
    table(["Status", "Lines", "What it means"], [["Supported", got.supported, "A source read for this audit says the same"], ["Partial", got.partial, "Direction right; a number, limit or detail is not fully backed"], ["Conflicting", got.conflicting, "A source disagrees, or two sources disagree with each other"], ["Unverified", got.unverified, "No source checked yet. This does not mean the line is wrong"]]), "",
    `Not counted above: ${citations.length} reading-list entries and ${alts.length} film descriptions.`, "",
    "## By method", "",
    table(["Method", "Lines", "Supported", "Partial", "Conflicting", "Unverified"], methods.map((m) => { const l = checkable.filter((i) => i.method === m), t = tally(l); return [NAMES[m], l.length, t.supported, t.partial, t.conflicting, t.unverified]; })), "",
    "## Every conflict", "",
    table(["#", "Topic", "Priority", "Finding"], conflicts.map((r) => [r[0], cap(titleOf(r)), r[5].pr, r[5].note])), "",
    "## What the sources stress and the drafts leave out", "",
    table(["#", "Method", "Priority", "Missing", "Source", "Question"], OMISSIONS.map(([id, m, p, t, ref, q]) => [id, m, p, t, cite(ref), q])), "",
    "## Human review status", "", table(["State", "Lines"], Object.entries(approvals)), "",
    "## Coverage", "",
    table(["Expected", "Found"], [["11 simple guides", count.simpleGuides], ["11 deeper guides", count.deepGuides], ["27 glossary terms, two levels", count.glossaryTerms], ["Plain-English words", count.plainWords], ["Method films", `${count.simpleFilms - 1} simple, ${count.scienceFilms} science`], ["Cycle film", 1], ["Film steps, each with a caption, transcript line and still", count.filmSteps], ["Comparisons between two methods", `${count.pairs} (emergency is left out on purpose)`], ["Ask Ova passages", count.passages], ["Handouts and QR pages", count.handouts], ["3D models", items.filter((i) => i.type === "3D model").length], ["Labelled parts", items.filter((i) => /part/.test(i.type)).length]]), "",
    gaps.length ? `**Unmatched:**\n${gaps.map((g) => `- ${g}`).join("\n")}` : "Every caption, comparison line, label, passage and handout traces back to a line in the guides.", "",
    "**Missing assets:** no narration recordings exist (67 files are listed in `content/narration.md`), so spoken wording was checked as text only. No approved library, handout or caption file exists, so nothing is public.", "",
    "## What could not be checked", "",
    "- SOGC’s full guidelines (JOGC) are behind a journal page. Only its public Sex & U pages and one search summary were used. The 2015 consensus is the version found; whether a newer one exists is not confirmed.",
    "- Studies were read as abstracts, except the Danish clot study of 2012, whose text was read in part.",
    "- One copper IUD’s instructions were read (Mona Lisa 10, 2016). Other models sold in Canada were not.",
    "- One combined pill’s monograph stands in for all combined pills.",
    "- Health Canada’s medical device licence listing was not searched, so copper IUD licence status is unconfirmed.", "",
    "## Sources read on 2026-12-30", "",
    ...Object.entries(SOURCES).map(([k, s]) => `- \`${k}\` ${s.issuer}. [${s.title}](${s.url}). ${s.date ?? "No date shown"}. ${s.scope}.`), "",
  ].join("\n"));

  /* ---------- 3. Visual-Review.md ---------- */
  const frames = path.join(out, "frames");
  const shots = existsSync(frames) ? new Set(readdirSync(frames)) : new Set();
  const visuals = items.filter((i) => i.kind === "visual");
  const shot = (id, step) => { const f = `${id.replace("drawing.", "")}.${step}.png`; return shots.has(f) ? `![${id}, ${step}](frames/${f})` : null; };
  const alts2 = (id) => byId.get(`film.${id.replace("drawing.", "")}.alt`)?.text;
  const claimFor = (rule) => rule && claims.find((i) => i.finding?.id === rule)?.id;
  write("Visual-Review.md", [
    "# What the pictures say", "", private_, "",
    "Written for: a clinician who has not seen Ova. Each picture is a question: does it say something the words do not?", "",
    "Frames were drawn from the film’s own code at the still moment of each step, without moving parts. Open a guide locally to see it move.", "",
    ...VISUALS.map(([id, step, implies, rule, ask], n) => {
      const image = id.startsWith("drawing.") ? shot(id, step) : meshShot(id, shots);
      const item = byId.get(id), film = byId.get(`film.${id.replace("drawing.", "")}.${step}`);
      const linked = RULES.find((r) => r[0] === rule);
      return [`## ${n + 1}. ${NAMES[item?.method] ?? "Comparison"} · ${step}`, "", image ?? "**Uninspected as an image in this packet.** Steps to see it are below.", "", `- **It implies:** ${implies}.`, ...(film ? [`- **Caption:** “${film.text}”`] : []), `- **Evidence:** ${linked ? `${linked[3]} (${linked[0]}), line \`${claimFor(rule)}\`` : "no linked line"}.`, `- **Question:** ${ask}`, `- **Find it:** \`${id}\`, step \`${step}\`. ${id.startsWith("mesh.") ? "Open the guide, then **Open the 3D model**." : "Open the guide, press the three dots on the player, and pick the part."}`, "", "**Answer:** ☐ fair ☐ change ☐ remove  Notes: ______________________", ""].join("\n");
    }),
    "## Every picture on record", "", `“Frame” means a still was drawn for this packet. “Question” means it is asked about above.`, "",
    table(["ID", "Shows", "Frame", "Question", "Text description"], visuals.map((v) => [`\`${v.id}\``, v.shows, v.id.startsWith("drawing.") ? (v.id === "drawing.compare" ? (shots.has("compare.periods.png") ? "yes" : "uninspected") : [...shots].some((f) => f.startsWith(`${v.id.replace("drawing.", "")}.`)) ? "yes" : "uninspected") : shots.has(`${v.id}.png`) ? "yes" : v.type === "3D part and label" ? "in the 3D views" : "uninspected", VISUALS.some((q) => q[0] === v.id) ? "yes" : "", alts2(v.id) ?? ""])), "",
  ].join("\n"));

  /* ---------- 4. IUD-Review.md ---------- */
  const [cu, ho] = ["copper-iud", "hormonal-iud"].map((id) => library.methods.find((m) => m.id === id));
  const iudRules = RULES.filter((r) => r[1] !== "*" && r[1].some((m) => m.endsWith("-iud")) && claims.some((i) => i.finding?.id === r[0]));
  const open = iudRules.filter((r) => r[3] !== "supported" || r[5]?.ask);
  const both = [["Summary", (m) => m.displayDraft.summary], ["Hormones", (m) => m.displayDraft.hormoneFieldRaw], ["Pregnancies per 100 users a year, typical use", (m) => m.displayDraft.annualTypicalUseRaw], ["Benefits", (m) => m.simple.sections.Pros], ["Trade-offs", (m) => m.simple.sections.Cons], ["Risks", (m) => m.simple.sections["Good to know (warnings)"]], ["Who should check first", (m) => m.simple.sections["Who should check first"]], ["How it works", (m) => m.inDepth.sections["How it works"]], ["Effect on the cycle", (m) => m.inDepth.sections["Effect on your cycle"]]];
  const pic = (f, alt) => (shots.has(f) ? `![${alt}](frames/${f})` : "*(not captured)*");
  write("IUD-Review.md", [
    "# IUD review packet", "", private_, "",
    "Written for: a clinician who places or counsels on IUDs. About 20 minutes. Nothing else in this folder is needed first.", "",
    `The two guides, their films and models, and what patients would take home. ${claims.filter((i) => i.method.endsWith("-iud") && i.type !== "citation" && i.type !== "text description").length} lines were checked. The ones that need you come first.`, "",
    "## Decisions needed", "",
    ...open.map((r, n) => { const f = r[5]; const lines = claims.filter((i) => i.finding?.id === r[0] && i.method.endsWith("-iud")); const refs = typeof r[4] === "function" ? r[4](lines[0].method) : r[4]; return [`### ${n + 1}. ${cap(titleOf(r))} · ${r[3]}`, "", `**The guide says:** “${lines[0].text}”${lines.length > 1 ? ` (and ${lines.length - 1} related ${lines.length === 2 ? "line" : "lines"})` : ""}`, "", ...(f.note ? [f.note, ""] : []), ...refs.map((x) => `- ${cite(x)}: ${x[2]}.`), "", ...(f.to ? [`**Suggested:** ${f.to}`, ""] : []), ...(f.ask ? [`**Question:** ${f.ask}`, ""] : []), "**Your correction:** ______________________________________________", ""].join("\n"); }),
    "## Pictures", "",
    table(["Copper IUD", "Hormonal IUD"], [[pic("copper-iud.wire.png", "Copper IUD in the uterus"), pic("hormonal-iud.place.png", "Hormonal IUD in the uterus")], [pic("copper-iud.sperm.png", "Copper and sperm"), pic("hormonal-iud.mucus.png", "Thicker mucus")], [pic("copper-iud.meet.png", "Sperm kept from the egg"), pic("hormonal-iud.lining.png", "Thinner lining")], [pic("3d.copper-iud.object.png", "Copper IUD 3D model"), pic("3d.hormonal-iud.object.png", "Hormonal IUD 3D model")], [pic("3d.copper-iud.body.png", "Copper IUD 3D model in the body"), pic("3d.hormonal-iud.body.png", "Hormonal IUD 3D model in the body")]]), "",
    "Questions about these are in [Visual-Review.md](Visual-Review.md). **Position, size, depth and thread length:** ☐ fair ☐ change: ______________", "",
    "## Side by side, as written", "", table(["", "Copper IUD", "Hormonal IUD"], both.map(([k, get]) => [k, get(cu), get(ho)])), "",
    "## What the comparison page says", "", byId.has("pair.hormonal-iud--copper-iud") || byId.has("pair.copper-iud--hormonal-iud") ? (byId.get("pair.hormonal-iud--copper-iud") ?? byId.get("pair.copper-iud--hormonal-iud")).text.split("\n").map((l) => `- ${l}`).join("\n") : "Not available.", "",
    "## Comparison page and printout", "", ["compare-iuds.png", "handout-iuds.png"].map((f) => (existsSync(path.join(out, f)) ? `- [${f}](${f})` : `- ${f}: not captured`)).join("\n"), "",
    "## Sign-off", "", "Filling this in records a decision. It publishes nothing.", "", "| | |", "| --- | --- |", "| Name and role | |", "| What was reviewed (guides, films, models, handout) | |", "| Date | |", "| Decision (approve, approve with the changes above, not yet) | |", "",
  ].join("\n"));

  /* ---------- 5. Changes-Since-Review.md ---------- */
  const old = new Map(baseline.items.map((i) => [i.id, i]));
  const list = (title, ids, tell) => (ids.length ? [`## ${title} (${ids.length})`, "", ...ids.slice(0, 200).flatMap(tell), ""] : []);
  const c = changes;
  write("Changes-Since-Review.md", [
    "# Changes since the baseline", "", private_, "",
    first || !c ? `**This run is the baseline**, ${baseline.date}. ${baseline.items.length} items were recorded. Edit the guides, run \`npm run content:audit\` again, and every added, changed or removed line appears here with whatever rests on it.` : `Baseline: ${baseline.date}, ${baseline.items.length} items.`, "",
    ...(c && Object.values(c).every((l) => !l.length) ? ["**Nothing has changed.**", ""] : []),
    ...(c ? [
      ...list("Changed", c.changed, (id) => [`- \`${id}\``, `  - Before: ${old.get(id).text}`, `  - After: ${byId.get(id).text}`, `  - Why again: the words, picture or label changed, so any earlier decision no longer applies.`]),
      ...list("Added", c.added, (id) => [`- \`${id}\`: ${byId.get(id).text.slice(0, 300)}`]),
      ...list("Removed", c.removed, (id) => [`- \`${id}\`: ${old.get(id).text.slice(0, 300)}`]),
      ...list("Now rests on something else", c.remapped, (id) => [`- \`${id}\``]),
      ...list("Its source changed", c.sourced, (id) => [`- \`${id}\``]),
      ...list("Needs another look because something under it changed", c.downstream, (id) => [`- \`${id}\` (${byId.get(id).type})`]),
      ...list("Layout only: look at the page, no medical review", c.looks, (id) => [`- \`${id}\`. Check that no warning is hidden, cut off or moved away from what it is about.`]),
    ] : []),
  ].join("\n"));

  return { items: items.length, lines: claims.length, checkable: checkable.length, comparedWithASource: checked, evidence: got, approval: approvals, corrections: corrections.length, conflicts: conflicts.length, omissions: OMISSIONS.length, pictureQuestions: VISUALS.length };
}

/** The 3D view where a part can be seen. */
function meshShot(id, shots) {
  const [, subject, target] = id.split("."), view = ["coil", "reservoir", "frame", "stem", "threads"].includes(target) ? "object" : "body";
  const f = `3d.${subject}.${view}.png`;
  return shots.has(f) ? `![${id}](frames/${f})` : null;
}

/** The line a suggested change is about: the one that holds the quoted words. */
function suggestionTarget(f, items) {
  const bare = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const want = bare(f.was.replace(/\(.*\)$/, "").split("…")[0]);
  return items.find((i) => i.finding?.id === f.id && bare(i.text).includes(want)) ?? items.find((i) => i.finding?.id === f.id);
}

const TITLES = { E01: "vomiting after an emergency pill", E02: "how many days the copper IUD works for after sex", E05: "restarting birth control after ulipristal", E18: "whether the copper IUD stops implantation (emergency guide)", E35: "medicines and the shot", E40: "how soon after a birth", E46: "who should not use the shot", E52: "past breast cancer and the hormonal IUD", E54: "who should not have a copper IUD", E120: "estrogen from the patch", E122: "how the two mini pills work", E126: "whether the copper IUD stops implantation", E127: "the reaction in the uterus: mild or pronounced", E151: "how long a hormonal IUD lasts", E152: "how long a copper IUD lasts", E79: "going through the wall of the uterus", E69: "breast cancer risk", E86: "pain at insertion", E80: "slipping out", E81: "infection after insertion", E115: "how well they work" };
const titleOf = (r) => TITLES[r[0]] ?? r[2].source.replace(/\\b|[()?:^$\\]/g, "").split("|")[0].toLowerCase();
