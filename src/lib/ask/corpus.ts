import { getAnnualMeasures, getLongTermNotes } from "../content/comparison";
import { METHOD_IDS, type MethodId } from "../content/ids";
import { passageId, resolveTargets } from "../content/passages";
import { getSharedGuidance, type SharedKey } from "../content/selectors";
import type { Library, Method } from "../content/schema";
import { SHARED_FOR } from "../content/shared-for";
import { parseBlocks, stripBullet, toSentences } from "../content/text";
import type { Captions } from "../explainer/captions";
import { explainersFor } from "../explainer/registry";
import type { Anchor } from "../explainer/steps";
import type { PassageSource, TargetId } from "../visual/registry";
import { referencesFor } from "./references";
import { keywords, variantIn } from "./topics";
import type { Reference, TopicId } from "./types";

export type StepLink = { explainerId: string; stepId: string; anchor: Anchor | null; caption: string };

/** One piece of the guides, word for word, with what it can be shown with. */
export type Passage = {
  id: string;
  subject: MethodId | "cycle" | "glossary";
  /** Explainer ID when the words are true of one version only. */
  variant: string | null;
  topics: TopicId[];
  depth: "simple" | "scientific";
  section: string;
  text: string;
  /** Sentence before this one, for lines such as "It also…". */
  lead: string;
  href: string;
  find: string[];
  steps: StepLink[];
  targetId: TargetId | null;
  references: Reference[];
  term: string | null;
  words: Set<string>;
};

export type Corpus = {
  passages: Passage[];
  titles: Record<MethodId, string>;
  /** Caption file present, so animation steps can be offered. */
  steps: Map<string, { subject: MethodId | "cycle"; variant: string | null; name: string; link: StepLink }>;
  library: Library;
};

const plain = (text: string) => text.replace(/\*\*/g, "");

/** Topics a sentence touches, judged by its own words. */
const TOUCHES: [TopicId, RegExp][] = [
  ["ovulation", /ovulat|no egg|LH rise/i],
  ["mucus", /mucus/i],
  ["lining", /\blining\b/i],
  ["periods", /\bperiods?\b|bleed|spotting|cramp/i],
  ["sti", /\bSTIs?\b|infections spread/],
  ["pain", /painful|\bpain (at|during|with)\b/i],
  ["hormones", /estrogen|progestin|\bhormon/i],
  ["missed", /hours late|late window|fall off|slips? out|break or slip|slipping|missed or late/i],
  ["medicines", /\bmedicines?\b|weaken/i],
];
const ENTERS = /\bblood\b|enters? the body|in the muscle|vaginal wall|through the skin|gut to|acts mainly|No medicine/i;
/** The device or part the sentence talks about. */
const DEVICE = /Copper is harmful|releases progestin inside/;

const LASTING = /\blasts?\b|\byears?\b|week|month|daily|every|window|reverse|\bdays\b/i;
const STEP_TOPICS: Record<string, TopicId[]> = { ovary: ["ovulation"], mucus: ["mucus"], lining: ["lining"] };
const touches = (text: string, section: string): TopicId[] => {
  // Long lists of conditions mention everything, and are about one thing.
  if (section === "Who should check first" || /surgical problems|cancer/.test(text)) return [];
  return TOUCHES.filter(([, r]) => r.test(text)).map(([t]) => t);
};

/** Sections of the guide page, by source heading. */
const ANCHORS: Record<string, string> = {
  "How it works": "how",
  "What happens in your body": "how",
  "Why side effects happen": "cycle",
  "Effect on your cycle": "cycle",
  "The numbers": "numbers",
  "Good to know (warnings)": "know",
  "Who should check first": "check",
};
const HEADING_TOPICS: Record<string, TopicId[]> = {
  "How it works": ["how"],
  "What happens in your body": [],
  "Why side effects happen": ["sideEffects"],
  "Effect on your cycle": ["periods"],
  "The numbers": [],
  "Good to know (warnings)": ["sideEffects"],
  "Who should check first": ["eligibility"],
};

type Draft = Pick<Passage, "id" | "subject" | "section" | "text" | "href"> & Partial<Passage>;
const make = (p: Draft): Passage => {
  const topics = [...new Set(p.topics ?? [])];
  return {
    variant: null, depth: "simple", lead: "", find: [p.text], steps: [], targetId: null, references: [], term: null, ...p, topics,
    words: new Set(keywords(`${p.lead ?? ""} ${p.text}`)),
  };
};

/** Lines that lean on the one before them, so they are never shown alone. */
const LEANS = /^(It (also|may|thickens|is not)|Its|They|This is|That is|These|There is less|The drospirenone type|Ulipristal can still)\b/;

function sentencesOf(markdown: string) {
  let index = 0;
  return parseBlocks(markdown).flatMap((block) =>
    (block.type === "list" ? block.items : [block.text]).flatMap((item) => {
      let lead = "";
      return toSentences(item).map((sentence) => {
        const text = plain(sentence);
        const own = LEANS.test(text) ? lead : "";
        lead = own ? `${own} ${text}` : text;
        return { index: index++, text, lead: own };
      });
    }),
  );
}

function stepLinks(subject: MethodId | "cycle", captions: Captions | null) {
  if (!captions) return [];
  return explainersFor(subject).flatMap((e) =>
    e.steps.flatMap((s) => {
      const draft = captions.entries[e.id]?.steps[s.id];
      if (!draft) return [];
      const link: StepLink = { explainerId: e.id, stepId: s.id, anchor: s.anchor, caption: draft.caption };
      return [{ link, name: draft.name, sources: draft.sources, variant: e.variant ? e.id : null, subject }];
    }),
  );
}

function methodPassages(library: Library, method: Method, captions: Captions | null): Passage[] {
  const id = method.id;
  const { displayDraft: card, simple, inDepth } = method;
  const base = `/birth-controls/${id}`;
  const at = (section: string) => `${base}#${id}-${section}`;
  const links = stepLinks(id, captions);
  const targets = resolveTargets(method);
  const out: Passage[] = [];
  const add = (p: Omit<Draft, "subject">) => out.push(make({ subject: id, variant: variantIn(id, p.text), ...p, topics: [...(p.topics ?? []), ...touches(p.text, p.section)] }));

  add({ id: `${id}.summary`, section: "Overview", text: card.summary, href: at("overview"), topics: ["what", ...(id.endsWith("-iud") ? (["device"] as const) : []), ...(LASTING.test(card.summary) ? (["duration"] as const) : [])] });
  out.push(make({ id: `${id}.hormones`, subject: id, section: "Overview", text: `Hormones: ${card.hormoneFieldRaw}`, find: [`Hormones: ${card.hormoneFieldRaw}`, card.hormoneFieldRaw], href: at("overview"), topics: ["hormones"] }));

  const measures = getAnnualMeasures(method);
  const measured = (value: string, variant: string | null, key: string) =>
    out.push(make({ id: `${id}.typical-use${key}`, subject: id, variant, section: "The numbers", text: value, find: ["Pregnancies with typical use"], href: at("numbers"), topics: ["effectiveness"] }));
  if (measures)
    for (const { label, value } of measures)
      measured(`Pregnancies with typical use${label ? ` (${label.toLowerCase()})` : ""}: ${value} per 100 users, per year.`, label ? variantIn(id, label) : null, label ? `-${label.toLowerCase()}` : "");
  getLongTermNotes(method).forEach((note, i) => out.push(make({ id: `${id}.long-term.${i}`, subject: id, section: "The numbers", text: plain(note), href: at("numbers"), topics: ["effectiveness"] })));

  const listed = (key: "pros" | "cons", topic: TopicId) =>
    card[key].map(stripBullet).forEach((text, i) =>
      add({ id: `${id}.${key}.${i}`, section: key === "pros" ? "Potential benefits" : "Trade-offs", text: plain(text), href: at("overview"), topics: [topic, ...(LASTING.test(text) ? (["duration"] as const) : []), ...(/effective/i.test(text) ? (["effectiveness"] as const) : [])] }));
  listed("pros", "benefits");
  listed("cons", "tradeoffs");

  const cycle = simple.sections["Effect on your cycle"];
  add({ id: `${id}.cycle`, section: "Changes to your cycle", text: `Effect on your cycle: ${plain(cycle)}`, find: [plain(cycle)], href: at("cycle"), topics: ["periods"] });

  for (const heading of ["Good to know (warnings)", "Who should check first"] as const)
    parseBlocks(simple.sections[heading])
      .flatMap((b) => (b.type === "list" ? b.items : [b.text]))
      .forEach((text, i) => add({ id: passageId(id, heading, i), section: heading === "Good to know (warnings)" ? "Good to know" : heading, text: plain(text), href: at(ANCHORS[heading]), topics: HEADING_TOPICS[heading] }));

  for (const heading of ["How it works", "What happens in your body", "Why side effects happen", "The numbers", "Effect on your cycle"] as const) {
    for (const { index, text, lead } of sentencesOf(inDepth.sections[heading])) {
      const mine = links.filter((l) => l.sources.some((s) => s.section === heading && plain(text).includes(s.quote)));
      const target = targets.find((t) => t.source === (heading as PassageSource) && t.passage && plain(t.passage) === text);
      // Every hormonal guide opens with the same background paragraph.
      const background = heading === "How it works" && /^(Your brain and ovaries|A part of the brain)/.test(text);
      const versions = [...new Set(mine.map((m) => m.variant))];
      out.push(
        make({
          id: passageId(id, heading, index),
          subject: id,
          variant: variantIn(id, text) ?? (versions.length === 1 ? versions[0] : null),
          depth: heading === "How it works" ? "simple" : "scientific",
          section: heading,
          text,
          lead,
          href: at(ANCHORS[heading]),
          find: [text, ...mine.map((m) => m.link.caption)],
          steps: mine.map((m) => m.link),
          targetId: target?.id ?? null,
          topics: background ? [] : [
            ...HEADING_TOPICS[heading],
            ...(ENTERS.test(text) && heading !== "The numbers" && heading !== "Why side effects happen" ? (["delivery"] as const) : []),
            ...(DEVICE.test(text) ? (["device"] as const) : []),
            ...(heading === "The numbers" ? [!measures || /pregnan/i.test(text) ? ("effectiveness" as const) : ("sideEffects" as const)] : []),
            ...touches(text, heading),
            // The step it explains can say more than the words do.
            ...mine.flatMap((m) => STEP_TOPICS[m.link.stepId] ?? []),
          ],
          references: referencesFor(id, heading, text),
        }),
      );
    }
  }

  const shared: Partial<Record<SharedKey, TopicId>> = { missedUse: "missed", medicines: "medicines" };
  for (const key of SHARED_FOR[id] ?? []) {
    const topic = shared[key];
    if (topic) out.push(make({ id: `${id}.shared.${key}`, subject: id, section: "Good to know", text: plain(getSharedGuidance(library, key)), href: at("know"), topics: [topic] }));
  }
  return out;
}

function cyclePassages(library: Library, captions: Captions | null): Passage[] {
  const links = stepLinks("cycle", captions);
  const deep = library.cycle["in-depth"];
  const read = (key: string, body: string, depth: Passage["depth"], section: string) =>
    sentencesOf(body).map(({ index, text, lead }) => {
      const mine = links.filter((l) => l.sources.some((s) => s.section === (depth === "simple" ? "simple" : "in-depth") && text.includes(s.quote)));
      return make({ id: `cycle.${key}.${index}`, subject: "cycle", section, text, lead, depth, href: "/anatomy#cycle", find: [text, ...mine.map((m) => m.link.caption)], steps: mine.map((m) => m.link), topics: ["periods", ...TOUCHES.filter(([, r]) => r.test(text)).map(([t]) => t)] });
    });
  return [
    ...read("simple", library.cycle.simple.intro, "simple", library.cycle.simple.heading),
    ...read("deep", deep.intro, "scientific", library.cycle.simple.heading),
    ...Object.entries(deep.sections).flatMap(([heading, body], i) => read(`deep-${i}`, body, "scientific", heading)),
  ];
}

/** Everything Ask Ova may quote. Built only from what this build may show. */
export function buildCorpus(library: Library, captions: Captions | null): Corpus {
  const steps: Corpus["steps"] = new Map();
  for (const subject of [...METHOD_IDS, "cycle"] as const)
    for (const { link, name, variant } of stepLinks(subject, captions)) steps.set(`${link.explainerId}/${link.stepId}`, { subject, variant, name, link });
  return {
    library,
    steps,
    titles: Object.fromEntries(library.methods.map((m) => [m.id, m.displayDraft.title])) as Record<MethodId, string>,
    passages: [
      ...library.methods.flatMap((m) => methodPassages(library, m, captions)),
      ...cyclePassages(library, captions),
      ...library.glossary.flatMap(({ term, simple, scientific }) => {
        const key = term.toLowerCase().replace(/[^a-z]+/g, "-");
        const common = { subject: "glossary" as const, section: "Definitions", href: "/anatomy#words", term };
        return [make({ ...common, id: `term.${key}`, text: simple }), make({ ...common, id: `term.${key}.scientific`, text: scientific, depth: "scientific" })];
      }),
    ],
  };
}
