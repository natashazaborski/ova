import { compareHref, type MethodId } from "../content/ids";
import { EXPLAINERS } from "../explainer/registry";
import type { Anchor } from "../explainer/steps";
import { findTarget, VISUALS, type TargetId } from "../visual/registry";
import type { Corpus, Passage } from "./corpus";
import { TOPICS, type AskContext, type PageAction, type TopicId } from "./types";

/**
 * The one list of things an answer may do to the page. Everything is built
 * from registry IDs. Nothing typed by a visitor or a model gets in here.
 */

/** The step that shows a method's main effect. */
export const MAIN_STEP: Record<string, string> = {
  "combined-pill": "ovary",
  patch: "ovary",
  ring: "ovary",
  "mini-pill.norethindrone": "mucus",
  "mini-pill.drospirenone": "mucus",
  shot: "ovary",
  implant: "ovary",
  "hormonal-iud": "mucus",
  "copper-iud": "sperm",
  "condoms.external": "hold",
  "condoms.internal": "hold",
  "emergency.levonorgestrel": "delay",
  "emergency.ulipristal": "delay",
  "emergency.copper": "sperm",
  "permanent.blocked": "stop",
  "permanent.removed": "stop",
};

/** Where each topic is found in the comparison and in a guide. */
export const ROW: Partial<Record<TopicId, string>> = { how: "how", delivery: "how", ovulation: "cycle", mucus: "how", lining: "how", periods: "cycle", hormones: "hormones", effectiveness: "typical-use", sideEffects: "know", eligibility: "check", sti: "sti", what: "what", duration: "what", medicines: "know", device: "what", missed: "know" };
export const SECTION: Partial<Record<TopicId, string>> = { how: "how", delivery: "how", ovulation: "how", mucus: "how", lining: "how", periods: "cycle", effectiveness: "numbers", sideEffects: "know", eligibility: "check", medicines: "know", missed: "know" };

const PICTURED = new Set<TopicId>(["how", "delivery", "ovulation", "mucus", "lining", "device"]);

function stepFor(corpus: Corpus, passage: Passage, topic: TopicId | null, variant: string | null) {
  const fits = (id: string) => !variant || !corpus.steps.get(id)?.variant || corpus.steps.get(id)?.variant === variant;
  // A plain line already names the part of the picture it goes with.
  if (passage.plain && passage.steps[0]) return `${passage.steps[0].explainerId}/${passage.steps[0].stepId}`;
  const own = passage.steps.map((s) => `${s.explainerId}/${s.stepId}`).filter(fits);
  // A question about the lining is shown the lining, even if the sentence covers more.
  const exact = topic === "lining" || topic === "mucus" ? own.find((k) => k.endsWith(`/${topic}`)) : null;
  if (exact) return exact;
  if (topic && PICTURED.has(topic) && passage.subject !== "cycle") {
    const explainers = EXPLAINERS.filter((e) => e.level === "simple" && e.methodId === passage.subject && (!variant || !e.variant || e.id === variant) && (!passage.variant || !e.variant || e.id === passage.variant));
    for (const e of explainers) {
      const step = topic === "how" ? MAIN_STEP[e.id] : topic === "ovulation" && e.methodId === "permanent" ? "effect" : topic === "delivery" || topic === "device" ? e.steps.find((s) => s.anchor === "delivery")?.id : null;
      if (step && corpus.steps.has(`${e.id}/${step}`)) return `${e.id}/${step}`;
    }
  }
  return own[0] ?? null;
}

const TOPIC_TARGET: Partial<Record<TopicId, TargetId>> = { ovulation: "ovary", mucus: "cervix", lining: "lining" };

function figure(corpus: Corpus, passage: Passage, topic: TopicId | null, variant: string | null): PageAction | null {
  const subject = passage.subject;
  if (subject === "glossary") return null;
  const key = stepFor(corpus, passage, topic, variant);
  const step = key ? corpus.steps.get(key)! : null;
  const explainer = step && EXPLAINERS.find((e) => e.id === step.link.explainerId);
  const wanted = topic === "device" && subject !== "cycle" ? VISUALS[subject].topics.device : topic && TOPIC_TARGET[topic];
  const target = subject === "cycle" ? null : (findTarget(subject, wanted) ?? findTarget(subject, passage.targetId));
  if (!step && !target) return null;
  const iud = subject === "copper-iud" || subject === "hormonal-iud";
  return {
    type: "figure",
    id: `figure:${subject}:${key ?? ""}:${target?.id ?? ""}:${topic ?? ""}`,
    name: step?.name ?? target!.name,
    methodId: subject,
    explainerId: step?.link.explainerId ?? null,
    stepId: step?.link.stepId ?? null,
    targetId: target?.id ?? null,
    anyVersion: Boolean(step?.variant) && !variant && !passage.variant,
    solid: iud ? (target?.id ?? explainer?.target3d[step!.link.stepId] ?? null) : null,
  };
}

/** Shows one word in the guide's own animation. */
export const termAction = (methodId: MethodId, term: string, show: string[]): PageAction | null => {
  const explainers = EXPLAINERS.filter((e) => e.methodId === methodId);
  for (const stepId of show) {
    const explainer = explainers.find((e) => e.steps.some((s) => s.id === stepId));
    if (explainer) return { type: "figure", id: `term:${term}`, name: term, methodId, explainerId: explainer.id, stepId, targetId: null, anyVersion: true, solid: null, point: term.toLowerCase() };
  }
  return null;
};

/** What one passage may do on the page the question came from. */
export function actionFor(corpus: Corpus, passage: Passage, topic: TopicId | null, variant: string | null, context: AskContext): PageAction | null {
  const { subject } = passage;
  if (subject === "glossary") return null;
  if (subject === "cycle") {
    if (context.page === "anatomy") return figure(corpus, passage, topic, null);
    return { type: "link", id: "open:cycle", name: "See the example cycle", href: "/anatomy#cycle" };
  }
  const row = topic && ROW[topic];
  if (context.on.includes(subject)) {
    const shown = !topic || PICTURED.has(topic) || passage.steps.length > 0 ? figure(corpus, passage, topic, variant) : null;
    if (shown) return shown;
    return context.page === "compare" && row ? { type: "row", id: `row:${row}`, name: TOPICS[topic], rowId: row } : null;
  }
  // Not on this page, so offer the way there and wait for a click.
  const beside = context.on.find((m) => m !== subject);
  if (beside) return openComparison(corpus, beside, subject, topic, anchorOf(corpus, passage, topic, variant));
  const section = (topic && SECTION[topic]) ?? "overview";
  return { type: "link", id: `open:guide:${subject}#${section}`, name: `Open the ${corpus.titles[subject]} guide`, href: `/birth-controls/${subject}#${subject}-${section}` };
}

function anchorOf(corpus: Corpus, passage: Passage, topic: TopicId | null, variant: string | null): Anchor | null {
  const key = topic && PICTURED.has(topic) ? stepFor(corpus, passage, topic, variant) : null;
  return key ? (corpus.steps.get(key)?.link.anchor ?? null) : null;
}

export function openComparison(corpus: Corpus, a: MethodId, b: MethodId, topic: TopicId | null, how: Anchor | null = null): PageAction {
  const row = how ? "mechanism" : ((topic && ROW[topic]) ?? "what");
  return { type: "link", id: `open:compare:${a}:${b}#${row}${how ? `-${how}` : ""}`, name: "See both side by side", href: `${compareHref(a, b)}${how ? "&part=" + (a === "patch" && b === "ring" ? "ring" : a === "ring" && b === "patch" ? "patch" : "routine") : `&row=${row}`}` };
}

/** Topics the comparison film has a part for. */
const FILMED = new Set<TopicId>(["periods", "hormones", "duration", "what", "how", "delivery", "pain"]);

export function comparisonAction(corpus: Corpus, methods: MethodId[], topic: TopicId | null, context: AskContext): PageAction | null {
  const [a, b] = methods;
  const here = context.page === "compare" && methods.every((m) => context.on.includes(m));
  if (!here) return openComparison(corpus, a, b, topic);
  // The film already shows both methods, so an answer about both goes there.
  if (corpus.plain && topic && FILMED.has(topic) && methods.every((m) => corpus.plain!.compare.fragments[m])) return { type: "figure", id: `pair:${a}:${b}:${topic}`, name: TOPICS[topic], methodId: a, explainerId: null, stepId: null, targetId: null, anyVersion: true, solid: null };
  const row = topic && ROW[topic];
  return row ? { type: "row", id: `row:${row}`, name: TOPICS[topic], rowId: row } : null;
}

const PARTS: [RegExp, TargetId][] = [
  [/\b(lining|endometrium)\b/, "lining"],
  [/\b(uterus|womb)\b/, "uterus"],
  [/\bcervix\b/, "cervix"],
  [/\bvagina\b/, "vagina"],
  [/\bright\b.*\bovar/, "ovary-right"],
  [/\bovar(y|ies)\b/, "ovary-left"],
  [/\bright\b.*\btube/, "tube-right"],
  [/\btubes?\b/, "tube-left"],
];
/** A named part of the general model on the Anatomy page. */
export function partFor(text: string): Extract<PageAction, { type: "part" }> | null {
  const targetId = PARTS.find(([r]) => r.test(text.toLowerCase()))?.[1];
  const part = VISUALS.anatomy.extras?.find((e) => e.id === targetId);
  return part ? { type: "part", id: `part:${part.id}`, name: part.name, targetId: part.id } : null;
}
