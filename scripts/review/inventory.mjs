/** Lists everything a reviewer has to look at, and what rests on what. Reads only. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { tidy } from "./engine.mjs";

const sha = (data) => createHash("sha256").update(data).digest("hex").slice(0, 16);
const LIB = "content/drafts/Ova-Content-Draft.json", PLAIN = "content/drafts/Ova-Plain-English.v1.json", FIRST = "content/drafts/Ova-Explainer-Captions.json";

/** One drawing's code: its function and every helper in the same folder it calls. */
function sceneCode(files) {
  const decls = new Map();
  for (const [file, text] of files) {
    const lines = text.split("\n"), starts = lines.flatMap((l, i) => (/^(?:export )?(?:const|function|async function) \w+/.test(l) ? [i] : []));
    starts.forEach((from, n) => {
      const name = /(?:const|function) (\w+)/.exec(lines[from])[1];
      decls.set(`${file}:${name}`, { file, name, body: lines.slice(from, starts[n + 1] ?? lines.length).join("\n") });
    });
  }
  return (file, name) => {
    const seen = new Set(), out = [];
    (function add(key) {
      const d = decls.get(key);
      if (!d || seen.has(key)) return;
      seen.add(key);
      out.push(d.body.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "").replace(/\s+/g, " "));
      for (const word of new Set(d.body.match(/\b[A-Za-z_]\w+\b/g))) for (const f of [d.file, "kit"]) if (word !== d.name) add(`${f}:${word}`);
    })(`${file}:${name}`);
    return out.sort().join("\n");
  };
}

export async function inventory({ load }, root = process.cwd(), files = {}) {
  const at = (f) => path.join(root, f);
  const json = (f) => (files[f] ? structuredClone(files[f]) : JSON.parse(readFileSync(at(f), "utf8")));
  const library = json(LIB), plain = existsSync(at(PLAIN)) || files[PLAIN] ? json(PLAIN) : null, first = existsSync(at(FIRST)) || files[FIRST] ? json(FIRST) : null;
  const [{ EXPLAINERS }, { buildCorpus }, { parseBlocks, toSentences: split, stripBullet, splitConditions }, { VISUALS }, { SCENES }, { buildComparison }, { SHARED_FOR }, { variantIn }, { CARE_COPY }, { pairStory }] = await Promise.all(
    ["src/lib/explainer/registry.ts", "src/lib/ask/corpus.ts", "src/lib/content/text.ts", "src/lib/visual/registry.ts", "src/lib/viewer/manifest.ts", "src/lib/content/comparison.ts", "src/lib/content/shared-for.ts", "src/lib/ask/topics.ts", "src/lib/ask/care.ts", "src/lib/content/pairs.ts"].map(load));

  /** "St. John’s wort" is not the end of a sentence. */
  const toSentences = (text) => split(text.replaceAll("St. John", "St.~John")).map((s) => s.replaceAll("St.~John", "St. John"));
  const raw = [], gaps = [];
  let n = 0;
  const add = (item) => (raw.push({ key: item.key ?? `k${n++}`, variant: null, uses: [], ...item }), raw.at(-1).key);
  const say = (markdown) => parseBlocks(markdown).flatMap((b) => (b.type === "list" ? b.items : [b.text]).flatMap(toSentences)).map(tidy).filter(Boolean);
  /** Claims by method and section, so quotes can be traced back to them. */
  const claims = [];
  const claim = (method, section, text, more = {}) => {
    const key = add({ scope: `${method}.${section.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "")}`, kind: "claim", type: more.type ?? "medical claim", method, variant: more.variant ?? (method in VISUALS && method !== "anatomy" ? variantIn(method, text) : null), text: tidy(text), loc: more.loc });
    claims.push({ key, method, section, text: tidy(text) });
    return key;
  };
  const from = (method, sections) => claims.filter((c) => c.method === method && sections.includes(c.section)).map((c) => c.key);
  /** Claims that a quotation touches. */
  const quoted = (method, section, quote) => {
    const q = tidy(quote), hits = claims.filter((c) => c.method === method && (!section || c.section === section) && (c.text.includes(q) || q.includes(c.text)));
    return hits.map((c) => c.key);
  };

  /* ---------- The professional guides ---------- */
  for (const m of library.methods) {
    const where = (p) => `${LIB} › methods[id=${m.id}] › ${p}`;
    claim(m.id, "Summary", m.displayDraft.summary, { loc: where("displayDraft.summary") });
    claim(m.id, "Hormones", `Hormones: ${m.displayDraft.hormoneFieldRaw}`, { loc: where("displayDraft.hormoneFieldRaw") });
    claim(m.id, "Typical use", `Pregnancies with typical use, per 100 users per year: ${m.displayDraft.annualTypicalUseRaw}`, { type: "statistic", loc: where("displayDraft.annualTypicalUseRaw") });
    for (const [heading, body] of Object.entries(m.simple.sections)) {
      const loc = where(`simple.sections["${heading}"]`);
      if (heading === "Who should check first")
        for (const para of body.split("\n\n")) {
          const parts = splitConditions(para);
          if (!parts) toSentences(para).forEach((s) => claim(m.id, heading, s, { type: "eligibility", loc }));
          else {
            const no = /do not use/i.test(parts.lead);
            const list = no ? parts.items : parts.items.flatMap((i) => i.split(/, (?=diabetes|several|are breast|gave birth|or take)/));
            list.forEach((i) => claim(m.id, no ? "Do not use" : "Ask first", `${tidy(parts.lead)} ${tidy(i).replace(/^or |[;.]$/g, "")}`, { type: "eligibility", loc }));
            if (parts.rest) toSentences(parts.rest).forEach((s) => claim(m.id, heading, s, { type: "eligibility", loc }));
          }
        }
      else for (const s of parseBlocks(body).flatMap((b) => (b.type === "list" ? b.items : [b.text]))) claim(m.id, heading, stripBullet(s), { type: heading.startsWith("Good") ? "risk" : "medical claim", loc });
    }
    for (const [heading, body] of Object.entries(m.inDepth.sections)) {
      const loc = where(`inDepth.sections["${heading}"]`);
      if (heading === "Want to read more") for (const s of body.split("\n").map((l) => stripBullet(l).trim()).filter(Boolean)) claim(m.id, heading, s, { type: "citation", loc });
      else for (const s of say(body)) claim(m.id, heading === "Effect on your cycle" ? "Effect on your cycle (detail)" : heading, s, { type: heading === "The numbers" ? "statistic" : "mechanism", loc });
    }
  }
  /* ---------- Cycle, shared notes, glossary ---------- */
  for (const s of say(library.cycle.simple.intro)) claim("cycle", "simple", s, { loc: `${LIB} › cycle.simple.intro` });
  const deep = library.cycle["in-depth"];
  for (const [h, body] of [["in-depth", deep.intro], ...Object.entries(deep.sections)]) for (const s of say(body)) claim("cycle", h, s, { type: "mechanism", loc: `${LIB} › cycle.in-depth › ${h}` });
  for (const s of library.sharedGuidance.intro.split(/\n{2,}/).flatMap(toSentences)) claim("shared", "guidance", s, { type: "safety", loc: `${LIB} › sharedGuidance.intro` });
  for (const g of library.glossary) for (const level of ["simple", "scientific"]) {
    const id = `glossary.${g.term.toLowerCase().replace(/[^a-z]+/g, "-")}.${level}`;
    add({ key: id, id, kind: "glossary", type: "definition", method: "glossary", text: `${g.term}: ${g[level]}`, loc: `${LIB} › glossary[term=${g.term}] › ${level}` });
  }

  /* ---------- The plain-English layer ---------- */
  const SOURCE = { summary: ["Summary"], like: ["Pros"], tricky: ["Cons"], how: ["How it works"], shorter: ["How it works"], why: ["How it works", "Effect on your cycle (detail)"], delivery: ["What happens in your body"], periods: ["Effect on your cycle (detail)", "Good to know (warnings)", "Why side effects happen"], use: ["Pros", "Cons", "Summary", "Good to know (warnings)", "Who should check first", "The numbers"] };
  const plainKeys = {};
  const captionKey = {};
  if (plain) {
    for (const [id, g] of Object.entries(plain.guides)) for (const [field, sections] of Object.entries(SOURCE)) {
      const text = [g[field]].flat();
      plainKeys[`${id}.${field}`] = text.flatMap(toSentences).map((s) => add({ scope: `${id}.plain.${field}`, kind: "plain", type: "plain wording", method: id, variant: variantIn(id, s), text: s, loc: `${PLAIN} › guides.${id}.${field}`, uses: from(id, sections) }));
    }
    for (const [term, t] of Object.entries(plain.glossary)) {
      const slug = term.toLowerCase().replace(/[^a-z]+/g, "-").replace(/-$/, "");
      const old = `glossary.${slug}.simple`;
      const main = ["whatItIs", "whatItDoes"].filter((k) => t[k]).map((k) => add({ key: `word.${slug}.${k}`, id: `word.${slug}.${k}`, kind: "plain", type: "definition", method: "glossary", text: `${term}: ${t[k]}`, loc: `${PLAIN} › glossary.${term}.${k}`, uses: [old] }));
      for (const [id, s] of Object.entries(t.here)) add({ key: `word.${slug}.here.${id}`, id: `word.${slug}.here.${id}`, kind: "plain", type: "plain wording", method: id, text: `${term}: ${s}`, loc: `${PLAIN} › glossary.${term}.here.${id}`, uses: [...main, ...from(id, ["How it works", "Effect on your cycle (detail)"])] });
    }
    for (const e of EXPLAINERS) {
      const entry = plain.captions.entries[e.id];
      if (!entry) { gaps.push(`Film ${e.id} has no captions`); continue; }
      add({ key: `film.${e.id}.alt`, id: `film.${e.id}.alt`, kind: "caption", type: "text description", method: e.methodId, variant: e.variant ? e.id : null, text: entry.description, loc: `${PLAIN} › captions.entries["${e.id}"].description` });
      for (const step of e.steps) {
        const s = entry.steps[step.id];
        if (!s) { gaps.push(`Film ${e.id} has no caption for ${step.id}`); continue; }
        const uses = s.sources.flatMap((q) => e.methodId === "cycle" ? claims.filter((c) => c.method === "cycle" && c.text.includes(tidy(q.quote))).map((c) => c.key) : [...quoted(e.methodId, q.section, q.quote), ...(q.section === "Effect on your cycle" ? quoted(e.methodId, "Effect on your cycle (detail)", q.quote) : [])]);
        if (!uses.length) gaps.push(`Film ${e.id}, ${step.id}: its source quote matches no claim`);
        const id = `film.${e.id}.${step.id}`;
        captionKey[`${e.id}/${step.id}`] = add({ key: id, id, kind: "caption", type: "caption, transcript and narration script", method: e.methodId, variant: e.variant ? e.id : null, text: s.caption, loc: `${PLAIN} › captions.entries["${e.id}"].steps.${step.id}`, uses });
      }
    }
    for (const [id, topics] of Object.entries(plain.compare.fragments)) for (const [topic, f] of Object.entries(topics))
      add({ key: `beside.${id}.${topic}`, id: `beside.${id}.${topic}`, kind: "comparison", type: "comparison line", method: id, text: f.say, loc: `${PLAIN} › compare.fragments.${id}.${topic}`, uses: f.sources.flatMap((q) => [...quoted(id, q.section, q.quote), ...(q.section === "Effect on your cycle" ? quoted(id, "Effect on your cycle (detail)", q.quote) : [])]) });
    for (const [topic, lines] of Object.entries(plain.compare.same)) for (const [k, s] of Object.entries(lines)) {
      const both = Object.entries(plain.compare.fragments).filter(([, t]) => t[topic].key === k).map(([id]) => `beside.${id}.${topic}`);
      add({ key: `beside.same.${topic}.${k}`, id: `beside.same.${topic}.${k}`, kind: "comparison", type: "comparison line", method: "comparison", text: s, loc: `${PLAIN} › compare.same.${topic}.${k}`, uses: both });
    }
    const ids = Object.keys(plain.compare.fragments);
    ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => {
      const story = pairStory(plain, library, a, b);
      if (!story) return gaps.push(`No comparison film for ${a} and ${b}`);
      const id = `pair.${story.a}--${story.b}`;
      add({ key: id, id, kind: "surface", type: "comparison film and page", method: "comparison", methods: [a, b], text: [story.takeaway, story.question, ...story.film.text.map((t) => t.caption)].join("\n"), loc: `/compare?a=${story.a}&b=${story.b}`, uses: [...["routine", "procedure", "periods", "hormones"].flatMap((t) => [`beside.${a}.${t}`, `beside.${b}.${t}`]), "drawing.compare"] });
    }));
  } else gaps.push("There is no plain-English layer");

  /* ---------- Drawings and models ---------- */
  const dir = at("src/components/explainer/scenes");
  const code = sceneCode([...readdirSync(dir).filter((f) => f.endsWith(".tsx")).map((f) => [f.slice(0, -4), readFileSync(path.join(dir, f), "utf8")]), ["kit", readFileSync(at("src/components/explainer/kit.tsx"), "utf8")]]);
  const index = readFileSync(path.join(dir, "index.ts"), "utf8");
  for (const [, scene, file, name] of index.matchAll(/"?([\w-]+)"?: \(\w*\) => import\("\.\/(\w+)"\)\.then\(\(m\) => m\.(\w+)/g)) {
    const e = EXPLAINERS.find((x) => x.sceneId === scene);
    const id = scene === "compare" ? "drawing.compare" : `drawing.${e?.id ?? scene}`;
    if (!e && scene !== "compare") gaps.push(`Scene ${scene} belongs to no film`);
    add({ key: id, id, kind: "visual", type: "animation", method: e?.methodId ?? "comparison", variant: e?.variant ? e.id : null, text: files.scenes?.[id] ?? sha(code(file, name)), shows: e ? `${e.steps.length} steps: ${e.steps.map((s) => s.id).join(", ")}` : "Every pair", loc: `src/components/explainer/scenes/${file}.tsx › ${name}`, uses: e ? e.steps.map((s) => captionKey[`${e.id}/${s.id}`]).filter(Boolean) : [] });
  }
  for (const [subject, v] of Object.entries(VISUALS)) {
    const method = subject === "anatomy" ? "anatomy" : subject;
    for (const t of [...v.targets, ...(v.extras ?? [])]) {
      const part = SCENES[subject]?.parts[t.id];
      const said = t.find && subject !== "anatomy" ? claims.filter((c) => c.method === subject && c.section === t.source && t.find.test(c.text)).slice(0, 1).map((c) => c.key) : [];
      if (t.find && !said.length) gaps.push(`${subject}: "${t.name}" points at a sentence that is not there`);
      const id = `${part ? "mesh" : "part"}.${subject}.${t.id}`;
      const label = files.labels?.[id] ?? t.name;
      add({ key: id, id, kind: "visual", type: part ? "3D part and label" : "labelled drawing part", method, text: JSON.stringify({ label, view: t.view, meshes: part?.meshes ?? null, views: part?.views ?? null, anchor: part?.anchor ?? null }), shows: `“${label}”${part ? `, meshes ${part.meshes.join(", ")}` : ""}`, loc: `src/lib/visual/registry.ts › ${subject} › ${t.id}${part ? "; src/lib/viewer/manifest.ts" : ""}`, uses: [...said, ...(part && existsSync(at("content/drafts/models")) ? [`model.${["coil"].includes(t.id) || subject === "copper-iud" && ["frame", "stem", "threads"].includes(t.id) ? "device-copper" : t.id === "reservoir" || subject === "hormonal-iud" && ["frame", "stem", "threads"].includes(t.id) ? "device-hormonal" : "anatomy"}`] : [])] });
    }
  }
  const models = at("content/drafts/models");
  for (const f of ["anatomy", "device-copper", "device-hormonal"]) {
    if (!existsSync(path.join(models, `${f}.glb`))) { gaps.push(`Model ${f}.glb is not built`); continue; }
    const scripts = ["anatomy.mjs", "devices.mjs", "field.mjs"].filter((s) => f === "anatomy" ? s !== "devices.mjs" : true).map((s) => readFileSync(at(`scripts/models/${s}`), "utf8").replace(/\s+/g, " ")).join("");
    add({ key: `model.${f}`, id: `model.${f}`, kind: "visual", type: "3D model", method: f === "anatomy" ? "anatomy" : f === "device-copper" ? "copper-iud" : "hormonal-iud", text: sha(scripts), shows: `${f}.glb`, loc: `content/drafts/models/${f}.glb, built by scripts/models` });
  }
  for (const f of ["method-art.tsx", "objects.tsx", "uterus.tsx", "lit.tsx"]) add({ key: `art.${f}`, id: `art.${f.slice(0, -4)}`, kind: "visual", type: "still drawing", method: "all", text: sha(readFileSync(at(`src/components/art/${f}`), "utf8").replace(/\s+/g, " ")), shows: "Still drawings and fallbacks", loc: `src/components/art/${f}` });

  /* ---------- Where people meet the words ---------- */
  const ROWS = { benefits: ["Pros"], "trade-offs": ["Cons"], what: ["Summary"], hormones: ["Hormones"], "typical-use": ["Typical use"], "long-term": ["The numbers"], cycle: ["Effect on your cycle (detail)"], sti: ["Pros", "Cons"], how: ["How it works"], know: ["Good to know (warnings)"], check: ["Who should check first", "Do not use", "Ask first"] };
  for (const m of library.methods) {
    const other = library.methods.find((o) => o.id !== m.id && o.comparisonMode !== "event-only");
    const table = buildComparison(library, m.id, other.id);
    for (const row of table.rows) add({ key: `row.${m.id}.${row.id}`, id: `row.${m.id}.${row.id}`, kind: "surface", type: "comparison table cell, web and clinic", method: m.id, text: JSON.stringify(row.a), loc: `/compare, row “${row.title}”`, uses: from(m.id, ROWS[row.id] ?? []) });
    const sharedText = (SHARED_FOR[m.id] ?? []).map((k) => (k === "medicines" ? /^Some seizure/ : /^Missed or late|^If you already/));
    const always = /^GET EMERGENCY|^These are uncommon|^Most methods do not|^How often|^VERY COMMON|^COMMON|^UNCOMMON|^RARE|^VERY RARE|^Labels|^For long-term|^General education|^The shot and IUDs/;
    add({ key: `handout.${m.id}`, id: `handout.${m.id}`, kind: "surface", type: "printed handout and QR page", method: m.id, text: `Built from the current text of ${m.id}`, loc: `/take-home/${m.id}`, uses: [...from(m.id, ["Summary", "Hormones", "Typical use", "Pros", "Cons", "Good to know (warnings)", "Who should check first", "Do not use", "Ask first", "Effect on your cycle", "Want to read more", ...(m.id === "permanent" ? ["The numbers"] : [])]), ...["summary", "like", "tricky", "how"].flatMap((f) => plainKeys[`${m.id}.${f}`] ?? []), ...claims.filter((c) => c.method === "shared" && (always.test(c.text) || sharedText.some((r) => r.test(c.text)))).map((c) => c.key), `art.method-art.tsx`] });
  }
  const corpus = buildCorpus(library, plain?.captions ?? null, plain);
  const bySubject = (id) => raw.filter((r) => (r.kind === "claim" || r.kind === "plain" || r.kind === "caption" || r.kind === "comparison") && r.method === id);
  const pools = new Map();
  for (const p of corpus.passages) {
    const subject = p.subject === "glossary" ? "glossary" : p.subject;
    if (!pools.has(subject)) pools.set(subject, [...bySubject(subject), ...(subject === "glossary" ? raw.filter((r) => r.kind === "glossary") : [])]);
    const whole = tidy(`${p.lead} ${p.text}`);
    const rests = pools.get(subject).filter((r) => {
      const t = tidy(r.text).replace(/^(Hormones|Pregnancies with[^:]*|[^:]{2,30}): /, (s) => (r.kind === "glossary" || r.id?.startsWith("word.") || r.scope?.endsWith(".hormones") ? "" : s));
      return t.length > 5 && (whole.includes(t) || t.includes(tidy(p.text)));
    }).map((r) => r.key);
    const extra = /\.typical-use/.test(p.id) || p.id.endsWith(".plain.numbers") ? from(subject, ["Typical use"]) : p.id.includes(".shared.") ? claims.filter((c) => c.method === "shared" && whole.includes(c.text)).map((c) => c.key) : p.section === "Who should check first" ? from(subject, ["Do not use", "Ask first", "Who should check first"]) : p.id.endsWith(".cycle") ? from(subject, ["Effect on your cycle"]) : [];
    if (!rests.length && !extra.length) gaps.push(`Ask Ova passage ${p.id} traces to no claim`);
    add({ key: `ask.${p.id}`, id: `ask.${p.id}`, kind: "surface", type: "Ask Ova passage, spoken and on screen", method: subject, variant: p.variant, text: whole, loc: p.href, uses: [...rests, ...extra] });
  }
  for (const [k, c] of Object.entries(CARE_COPY)) add({ key: `care.${k}`, id: `care.${k}`, kind: "claim", type: "safety", method: "shared", text: `${c.title}. ${c.body}`, loc: "src/lib/ask/care.ts › CARE_COPY" });
  const factsFile = "content/drafts/Ova-Facts.v1.json";
  if (existsSync(at(factsFile))) for (const f of json(factsFile).facts) add({ key: `fact.${f.id}`, id: `fact.${f.id}`, kind: "claim", type: "statement Ask Ova may use with Groq", method: f.about, variant: f.variant ?? null, text: f.says, loc: `${factsFile} › ${f.id}`, factSources: f.sources });

  // Every figure on the first screens, and the words about using it correctly.
  const figuresFile = "content/drafts/Ova-Effectiveness.v1.json";
  if (existsSync(at(figuresFile))) {
    const { records, correctUse } = json(figuresFile);
    for (const r of records.filter((x) => x.use === "shown")) {
      const others = records.filter((o) => o.use === "other" && o.method === r.method && o.variant === r.variant && o.basis === r.basis), apart = others.filter((o) => o.value.high !== r.value.high && !(r.value.shape === "under" && o.value.high < r.value.high));
      add({ key: `number.${r.id}`, id: `number.${r.id}`, kind: "claim", type: "statistic", method: r.method, variant: r.variant, text: `First-year pregnancies per ${r.denominator}, ${r.basis} use: ${r.words}`, loc: `${figuresFile} › ${r.id}`, uses: r.basis === "typical" ? from(r.method, ["Typical use"]) : [], figure: { apart: apart.map((o) => `${o.source}: ${o.words}`), backed: r.source !== "keea" || others.length > apart.length } });
    }
    for (const [m, c] of Object.entries(correctUse)) add({ key: `number.${m}.means`, id: `number.${m}.means`, kind: "claim", type: "plain wording", method: m, text: c.text, loc: `${figuresFile} › correctUse.${m}` });
  }

  /* ---------- Layout: looked at, never medically re-reviewed by itself ---------- */
  for (const f of ["src/app/globals.css", "src/app/birth-controls/[id]/page.tsx", "src/app/compare/page.tsx", "src/app/page.tsx", "src/components/clinic/take-home-guide.tsx", "src/components/warning-signs.tsx", "src/components/explainer/explainer-figure.tsx", "src/components/visual/guide-figure.tsx"])
    if (existsSync(at(f))) add({ key: `layout.${f}`, id: `layout.${f}`, kind: "layout", type: "layout", method: "all", text: files.layout?.[f] ?? sha(readFileSync(at(f))), loc: f });

  /* ---------- Does it add up? ---------- */
  const count = { simpleGuides: library.methods.filter((m) => m.simple).length, deepGuides: library.methods.filter((m) => m.inDepth).length, glossaryTerms: library.glossary.length, plainWords: plain ? Object.keys(plain.glossary).length : 0, films: EXPLAINERS.length, simpleFilms: EXPLAINERS.filter((e) => e.level === "simple").length, scienceFilms: EXPLAINERS.filter((e) => e.level === "science").length, filmSteps: EXPLAINERS.reduce((a, e) => a + e.steps.length, 0), pairs: raw.filter((r) => r.id?.startsWith("pair.")).length, passages: corpus.passages.length, handouts: library.methods.length, firstCaptions: first ? Object.keys(first.entries).length : 0 };
  return { raw, gaps, count, library, plain };
}
