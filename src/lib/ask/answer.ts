import { METHOD_IDS, type MethodId } from "../content/ids";
import { lower } from "../content/pairs";
import { actionFor, comparisonAction, MAIN_STEP, partFor, termAction } from "./actions";
import type { CareKind } from "./care";
import type { Suggestible } from "./commands";
import type { Corpus, Passage } from "./corpus";
import { clean, findMethods, findTopic, keywords, variantIn } from "./topics";
import { TOPICS, type AskContext, type AskReply, type AskRequest, type Choice, type Excerpt, type PageAction, type TopicId } from "./types";

/** The only thing a model may return. IDs from the current turn, no prose.
 * Its depth is a hint: detail opens by itself only when someone asks for it. */
export type AnswerPlan = {
  kind: "explain" | "compare" | "define" | "clarify" | "unavailable" | "care" | "command";
  passageIds: string[];
  depth: "simple" | "scientific";
  actionId: string | null;
  clarificationId: string | null;
  commandId?: string | null;
};

type Subject = MethodId | "cycle";
export type Turn = {
  corpus: Corpus;
  stage: "draft" | "reviewed";
  context: AskContext;
  subjects: Subject[];
  variant: string | null;
  topic: TopicId | null;
  /** The topic came from the visitor's own words. */
  sure: boolean;
  words: string[];
  /** The visitor asked for the technical version. */
  detail: boolean;
  /** Picture commands on offer. Only when the words match no topic. */
  commands: Suggestible[];
  message: string | null;
  candidates: Passage[];
  actions: Map<string, PageAction>;
  /** IDs of the actions one passage supports. */
  supports: (passage: Passage) => string[];
};

const COMPARING = /\b(compare[ds]?|versus|vs\.?|differ\w*|both|which (one|has|is|method)|than)\b/;
const POINTING = /\b(this|it|its|that|one)\b/;
const DEFINING = /\b(what (is|are|does|do)|what's|whats|define|definition|mean(s|ing)?)\b/;
const DETAIL = /\b(scientific\w*|technical\w*|in depth|detail(s|ed)?|mechanism|pharmac\w*|exactly how)\b/;
const ANNUAL = new Set<TopicId>(["effectiveness"]);

const aboutMethod = (corpus: Corpus, id: Subject, variant: string | null) => {
  if (id === "cycle") return "Your cycle";
  const name = variant && [...corpus.steps.values()].some((s) => s.variant === variant) ? variant.split(".")[1] : null;
  return name && variant?.startsWith(`${id}.`) ? `${corpus.titles[id]} (${name === "copper" ? "copper IUD" : name})` : corpus.titles[id];
};
const aboutOf = (corpus: Corpus, subjects: Subject[], variant: string | null, topic: TopicId | null) =>
  [subjects.map((s) => aboutMethod(corpus, s, variant)).join(" and "), topic && TOPICS[topic]].filter(Boolean).join(" · ");

const fits = (p: Passage, variant: string | null) => !variant || !p.variant || p.variant === variant;
const ofSubject = (corpus: Corpus, subject: Subject, variant: string | null) => corpus.passages.filter((p) => p.subject === subject && fits(p, subject === "cycle" ? null : variant));

/** Rarer words say more about what a question wants. */
function weigher(corpus: Corpus) {
  const counts = new Map<string, number>();
  for (const p of corpus.passages) for (const w of p.words) counts.set(w, (counts.get(w) ?? 0) + 1);
  return (w: string) => (counts.has(w) ? Math.log(1 + corpus.passages.length / counts.get(w)!) : 0);
}

type Asked = { /** The one kind of method on show, if any. */ kind?: string | null; topic: TopicId | null; words: string[]; why: boolean; where: boolean; /** One line per method, from the row being compared if it says enough. */ beside?: boolean };

function score(p: Passage, asked: Asked, weight: (w: string) => number): number {
  const { topic, words, why, where, beside, kind } = asked;
  // The plain line for a topic answers first. The full guide backs it up.
  let total = p.plain && topic && p.topics.includes(topic) ? 16 : 0;
  total += words.reduce((sum, w) => sum + (p.words.has(w) ? 1.6 * weight(w) : 0), 0);
  if (topic && p.topics.includes(topic)) total += 10;
  if (topic === "how" && p.steps.some((s) => MAIN_STEP[s.explainerId] === s.stepId)) total += 6;
  if (topic === "delivery" && p.steps.some((s) => s.anchor === "delivery")) total += 4;
  if (topic === "ovulation") total += (p.steps.length ? 3 : 0) + (/no egg|ovulat/i.test(p.text) ? 2 : 0) + (p.section === "How it works" ? 1 : 0);
  if ((topic === "mucus" || topic === "lining") && p.section === "How it works") total += 3;
  if (topic === "periods" && p.subject !== "cycle") total += (/period|bleed|spotting/i.test(p.text) ? 4 : 0) + (p.section === "Good to know" ? 2 : 0) + (p.section === "Effect on your cycle" ? 1 : 0) + (p.id.endsWith(".cycle") ? 4.5 : 0);
  if (beside && topic === "periods" && p.section === "Effect on your cycle" && /period|bleed|spotting/i.test(p.text)) total += 6;
  if (topic === "hormones" && p.id.endsWith(".hormones")) total += 6;
  if (topic === "sideEffects" && p.section === "Good to know") total += 3;
  if (topic === "effectiveness" && p.id.includes(".typical-use")) total += 5;
  if (topic === "what" && p.id.endsWith(".summary")) total += 5;
  if (topic === "duration" && /\blasts?\b|\byears\b|every|weekly|daily|weeks/i.test(p.text)) total += p.id.endsWith(".summary") ? 5 : 3;
  if (topic === "missed" && p.id.includes(".shared.")) total += 3;
  if (why && p.section === "Why side effects happen" && topic !== "ovulation") total += 22;
  if (topic === "ovulation" && p.id.endsWith(".plain.why")) total += 6;
  // Lines written to sit beside another method, only when two are being compared.
  if (p.id.includes(".plain.beside.")) total += beside ? 20 : -40;
  // Someone looking at one kind is told about that kind.
  if (p.plain && p.variant && kind === p.variant) total += 12;
  else if (p.plain && p.variant) total -= 14;
  if (where && (p.id.endsWith(".summary") || p.id.endsWith(".plain.what"))) total += 14;
  return total;
}

const rank = (list: Passage[], asked: Asked, weight: (w: string) => number) =>
  list.map((p) => ({ p, s: score(p, asked, weight) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s || (a.p.depth === b.p.depth ? 0 : a.p.depth === "simple" ? -1 : 1)).map((r) => r.p);

/** When a guide has no sentence on a topic, the nearest one that is still true. */
const NEXT: Partial<Record<TopicId, TopicId>> = { delivery: "what", device: "what", mucus: "how", ovulation: "periods" };

const LISTED = new Set<TopicId>(["benefits", "tradeoffs"]);
const STRICT = new Set<TopicId | null>(["sideEffects", "medicines", "eligibility", "what", "benefits", "tradeoffs", "pain", null]);

/** Picks the passages for one method, or none if the guide does not say. */
function pick(corpus: Corpus, subject: Subject, variant: string | null, asked: Asked, weight: (w: string) => number, brief: boolean): Passage[] {
  const list = ofSubject(corpus, subject, variant);
  const { topic, words } = asked;
  const known = words.filter((w) => list.some((p) => p.words.has(w)));
  // A specific thing the guide never mentions. Say so, do not answer nearby.
  if (words.length > 0 && known.length === 0 && STRICT.has(topic)) return [];
  if (!topic && known.length === 0) return [];
  const about = topic ? list.filter((p) => p.topics.includes(topic)) : list;
  if (about.length === 0 && topic && subject === "cycle") return pick(corpus, subject, variant, { ...asked, topic: null }, weight, brief);
  if (about.length === 0 && topic) return NEXT[topic] ? pick(corpus, subject, variant, { ...asked, topic: NEXT[topic]!, words: [] }, weight, brief) : [];
  let ranked = rank(about, asked, weight);
  if (known.length > 0 && topic && STRICT.has(topic)) ranked = ranked.filter((p) => known.some((w) => p.words.has(w)));
  const top = ranked[0];
  if (!top) return [];
  if (topic && LISTED.has(topic) && known.length === 0) return about.filter((p) => p.section === top.section).slice(0, 5);
  // Versions of one method differ, so show each instead of blending them.
  if (!variant && top.variant && !top.plain) {
    const others = ranked.filter((p) => p.variant && p.variant !== top.variant && p.section === top.section);
    const versions = [top, ...others.filter((p, i) => others.findIndex((o) => o.variant === p.variant) === i)];
    const order = corpus.passages;
    if (versions.length > 1) return versions.slice(0, 3).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  }
  if (brief) return [top];
  if (topic === "sideEffects" && known.length === 0) return ranked.slice(0, 3);
  if (topic === "periods" && subject !== "cycle" && !top.plain) return [top, ...ranked.slice(1).filter((p) => /period|bleed|spotting/i.test(p.text) && p.section !== "How it works").slice(0, 1)];
  return [top];
}

const blank = (request: AskRequest, stage: AskReply["stage"]): AskReply => ({
  kind: "unavailable", care: null, command: null, via: "local", fellBack: false, stage, about: "", message: null, excerpts: [], deeper: [], deep: false, note: null, action: null, choices: [], links: [],
  context: { ...request.context, phrase: null },
});

/** Nothing has been approved for this build, so there is nothing to quote. */
export const unpublished = (request: AskRequest): AskReply => ({
  ...blank(request, null),
  message: "Ova’s guides aren’t published yet. They go online only after a licensed clinician has reviewed them.",
});

const excerpt = (corpus: Corpus, p: Passage, shown: Passage[] = []): Excerpt => {
  // Do not repeat a lead-in that is already on screen.
  const lead = shown.some((s) => s !== p && `${s.lead} ${s.text}`.includes(p.lead)) ? "" : p.lead;
  return {
  passageId: p.id,
  source: p.subject === "glossary" ? `Definitions · ${p.term}` : p.subject === "cycle" ? `Anatomy · ${p.section}` : `${corpus.titles[p.subject]} · ${p.section}`,
  text: lead ? `${lead} ${p.text}` : p.text,
  who: p.subject === "glossary" || p.subject === "cycle" ? null : corpus.titles[p.subject],
  plain: p.shorter ?? (p.plain ? null : (p.steps[0]?.caption ?? null)),
  href: p.href,
  find: lead ? [`${lead} ${p.text}`, ...p.find] : p.find,
  references: p.references,
  };
};

export type Prepared = { reply: AskReply } | { turn: Turn; plan: AnswerPlan };

/** Works out what is being asked, using the page before guessing. */
export function prepare(request: AskRequest, corpus: Corpus, stage: "draft" | "reviewed"): Prepared {
  const { context } = request;
  const question = clean(request.question);
  const named = findMethods(question);
  const comparing = COMPARING.test(named.rest);
  const pair = context.on.length === 2 ? context.on : context.pair;
  const base = blank(request, stage);
  const phrase = context.phrase ? clean(context.phrase) : null;
  const topicAsked = findTopic(question);
  const titled = (id: MethodId, extra: Partial<AskContext> = {}): Choice => ({ id: `method:${id}`, label: corpus.titles[id], context: { methodId: id, variant: null, ...extra } });
  const whichOne = (ids: readonly MethodId[], message = "Which one do you mean?"): Prepared => ({
    reply: { ...base, kind: "clarify", about: topicAsked ? TOPICS[topicAsked] : "", message, choices: ids.map((id) => titled(id)), context: { ...context, topic: topicAsked ?? context.topic } },
  });

  // Definitions first: a word on its own, wherever it was picked up.
  const terms = corpus.passages.filter((p) => p.term && p.depth === "simple");
  const names = (p: Passage) => [p.term!, ...p.aliases].map((n) => n.toLowerCase());
  const termIn = (text: string) => {
    const hits = terms.flatMap((p) => names(p).filter((n) => new RegExp(`(?<![\\w-])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?(?![\\w-])`).test(text)).map((n) => ({ p, size: n.length }))).sort((a, b) => b.size - a.size);
    return hits[0]?.p ?? null;
  };
  const left = keywords(named.rest);
  const phraseTerm = phrase && phrase.length > 2 ? (termIn(phrase) ?? (phrase.length > 4 ? terms.find((p) => names(p).some((n) => n.startsWith(phrase))) : null) ?? null) : null;
  const ownTerm = termIn(question);
  const onlyTerm = ownTerm && left.every((w) => names(ownTerm).some((n) => keywords(n).includes(w)));
  const define = DEFINING.test(question) && !named.sure.length && (onlyTerm ? ownTerm : left.length === 0 && phraseTerm && phrase!.split(" ").length <= 5 ? phraseTerm : null);
  if (define) {
    const deep = corpus.passages.find((p) => p.id === `${define.id}.scientific`);
    const own = context.methodId ?? (context.on.length === 1 ? context.on[0] : null);
    const entry = corpus.plain?.glossary[define.term!], here = own && entry?.here[own];
    // What it is and does comes first. Then why it matters for this method.
    const found = { ...excerpt(corpus, define), find: [define.term!] };
    // "What do ovaries do?" is answered with what they do.
    const says = entry?.whatItDoes && /\b(do|does)\b/.test(question) && !/\bmean/.test(question) ? entry.whatItDoes : found.text;
    const words = { ...found, text: here ? `${says} ${here}` : says };
    const action = context.page === "anatomy" ? partFor(define.term!) : own && entry ? termAction(own, define.term!, entry.show) : null;
    const name = define.term![0].toUpperCase() + define.term!.slice(1);
    return {
      reply: { ...base, kind: "answer", about: own ? `${corpus.titles[own]} · ${name}` : name, excerpts: [words], deeper: deep ? [excerpt(corpus, deep)] : [], action, context: { ...context, phrase: define.term } },
    };
  }

  // Which method? Named beats selected, and selected beats the page.
  const subjects: Subject[] = [...named.sure];
  for (const group of named.either) {
    const known = group.filter((id) => subjects.includes(id));
    if (known.length) continue;
    const here = context.methodId && group.includes(context.methodId) ? [context.methodId] : group.filter((id) => pair.includes(id) || context.on.includes(id));
    if (here.length === 1) subjects.push(here[0]);
    else if (comparing || /\b(iuds|pills)\b/.test(question)) subjects.push(...group);
    else return whichOne(group);
  }
  if (subjects.length === 1 && comparing && context.methodId && context.methodId !== subjects[0] && /\b(from|than|vs|versus|with|to)\b/.test(named.rest)) subjects.unshift(context.methodId);
  if (subjects.length === 0) {
    const other = /\bother (one|method)\b/.test(question) && context.methodId ? pair.find((id) => id !== context.methodId) : null;
    if (other) subjects.push(other);
    else if (comparing && pair.length === 2) subjects.push(...pair);
    else if (context.methodId) subjects.push(context.methodId);
    else if (pair.length === 2) {
      if (POINTING.test(question)) return whichOne(pair);
      subjects.push(...pair);
    } else if (context.on.length === 1) subjects.push(context.on[0]);
  }
  subjects.splice(2);

  // Which topic? The question first, then what was being read.
  const removed = topicAsked ? keywords(named.rest.replace(/\bcopper\b/g, "")) : left;
  const generic = new Set(keywords("side effects effect risk risks safe safety danger dangerous problem problems effective effectiveness fail failure chance chances odds rate typical number numbers statistics hormone hormones hormonal period periods cycle cycles last replace medicine medicines medication medications drug drugs interact interaction sti std miss missed forget forgot late fall break slip pros cons benefit benefits advantage advantages disadvantage disadvantages downside downsides trade-off trade-offs mechanism ovulate ovulation egg eggs mucus lining delivered enter prevent stop stops pregnancy pregnant blood bloodstream body absorb absorbed travel reach system avoid check first suitable warning warnings tell describe exactly protect protection against pain painful"));
  const words = [...new Set([...removed.filter((w) => !generic.has(w)), ...(phrase ? keywords(phrase).filter((w) => left.length === 0 || topicAsked === null || w.length > 3) : [])])];
  const follows = topicAsked === null && left.length === 0 && !phrase;
  const topic = topicAsked === "what" && phrase ? null : (topicAsked ?? (follows ? (context.topic ?? "what") : null));
  const asked: Asked = { topic, words, why: /\bwhy\b/.test(question), where: /\bwhere\b/.test(question) && topic !== "delivery" };

  // The Anatomy page answers about the cycle and the drawing.
  const part = context.page === "anatomy" ? partFor(phrase ?? question) : null;
  if (subjects.length === 0) {
    const cycle = context.page === "anatomy" || /\b(menstrual|the|my|your|a) cycle\b/.test(question) || (topic && ["ovulation", "periods", "lining", "mucus"].includes(topic)) || /\bsperm|follic|luteal|corpus|gnrh\b/.test(question);
    if (!cycle && topic && topic !== "what") return whichOne(METHOD_IDS, "Which method would you like to know about?");
    if (cycle) subjects.push("cycle");
  }
  if (part && /\b(where|show|find|point|what|this|which)\b/.test(question)) {
    const term = termIn(part.name.toLowerCase());
    return { reply: { ...base, kind: "answer", about: `Anatomy · ${part.name}`, action: part, excerpts: term ? [excerpt(corpus, term)] : [], message: term ? null : `${part.name}: marked on the drawing. Ova has no written description of this part yet.`, context: { ...context, phrase: part.name } } };
  }

  const none = (): Prepared => {
    const id = subjects[0];
    const name = id && id !== "cycle" ? corpus.titles[id] : null;
    return {
      reply: {
        ...base,
        about: aboutOf(corpus, subjects, null, null),
        message: name ? `Ova’s guide to ${lower(name)} doesn’t cover that, so Ova won’t guess.` : "Ova’s library doesn’t cover that, so Ova won’t guess.",
        links: [...(name ? [{ label: "Read the whole guide", href: `/birth-controls/${id}` }] : [{ label: "Browse all methods", href: "/birth-controls" }]), { label: "Save it for a visit", href: "/appointment" }],
        context: { ...context, methodId: id && id !== "cycle" && subjects.length === 1 ? id : context.methodId, phrase: null },
      },
    };
  };
  if (subjects.length === 0) return none();

  const weight = weigher(corpus);
  // A model may recognise a rewording that word matching cannot. It is asked
  // only when the topic is unclear, never when the guide is known to be silent.
  const open = request.mode === "groq" && topicAsked === null;
  if (!open && words.length > 0 && words.every((w) => weight(w) === 0) && STRICT.has(topic)) return none();

  const only = subjects.length === 1 ? subjects[0] : null;
  const spoken = only && only !== "cycle" ? (named.variant ?? variantIn(only, question)) : null;
  // Naming both versions asks about both.
  const bothVersions = /\binternal\b/.test(question) && /\bexternal\b/.test(question) || (/norethindrone/.test(question) && /drospirenone|slynd/.test(question));
  const carried = only && context.variant?.startsWith(`${only}.`) ? context.variant : null;
  const variant = bothVersions ? null : (spoken?.startsWith(`${only}.`) ? spoken : null) ?? carried;

  // Emergency contraception is for one event, so yearly figures never compare.
  const event = subjects.length === 2 && subjects.includes("emergency") && topic !== null && ANNUAL.has(topic);
  const usedTopic: TopicId | null = event ? "what" : topic;
  const use: Asked = { ...asked, kind: variant, topic: usedTopic, words: event ? [] : words, beside: subjects.length === 2 };

  const picks = subjects.map((s) => pick(corpus, s, variant, use, weight, subjects.length === 2));
  const chosen = picks.flat();

  // "How do the …" is only a guess when the rest of the question is unfamiliar.
  const guess = (topicAsked === "how" || topicAsked === "what") && words.length > 0 && !subjects.some((s) => ofSubject(corpus, s, variant).some((p) => words.some((w) => p.words.has(w))));
  const sure = topicAsked !== null && !guess;

  // A short list for the model: the best guesses, then one of each main kind.
  const pool = subjects.flatMap((s, i) => {
    const list = ofSubject(corpus, s, variant);
    const near = rank(list, use, weight).slice(0, sure ? 3 : 1);
    const main = sure ? [] : (["how", "delivery", "periods", "effectiveness", "sideEffects", "eligibility"] as const).flatMap((t) => rank(list.filter((p) => p.topics.includes(t)), { topic: t, words: [], why: false, where: false }, weight).slice(0, 1));
    return [...picks[i], ...near, ...main].filter((p, j, all) => all.indexOf(p) === j).slice(0, subjects.length === 2 ? 3 : 6);
  });
  const candidates = [...new Set([...chosen, ...pool])].filter((p) => !/:$/.test(p.text)).slice(0, 8);

  const turn: Turn = { corpus, stage, context, subjects, variant, topic: usedTopic, sure, words, detail: DETAIL.test(question), commands: sure ? [] : (context.can ?? []), message: event ? "These two have different purposes, so yearly pregnancy figures don’t compare." : null, candidates, actions: new Map(), supports: (p) => actionsOf(turn, [p]).map((a) => a.id) };
  for (const p of candidates) for (const a of actionsOf(turn, [p])) turn.actions.set(a.id, a);
  if (only === "emergency" && topic === "effectiveness") turn.message = "Emergency contraception is for use after sex, not all year, so there is no yearly figure.";
  const unnamed = topic === "medicines" ? /\b(antibiotics?|supplements?)\b/.exec(question)?.[0] : null;
  if (unnamed && chosen.length && !chosen.some((p) => p.text.toLowerCase().includes(unnamed))) turn.message = `The guide doesn’t mention ${unnamed} as a group. This is what it says about medicines. A pharmacist can check yours.`;
  const enough = picks.every((p) => p.length > 0);
  if (!enough) {
    // Half an answer to a comparison would mislead.
    if (candidates.length === 0 || (words.length > 0 && !open)) return none();
    return { turn, plan: { kind: "unavailable", passageIds: [], depth: "simple", actionId: null, clarificationId: null } };
  }
  const first = actionsOf(turn, chosen)[0];
  return { turn, plan: { kind: subjects.length === 2 ? "compare" : "explain", passageIds: chosen.map((p) => p.id), depth: "simple", actionId: first?.id ?? null, clarificationId: null } };
}

/** The actions these passages support, best first. */
export function actionsOf(turn: Turn, passages: Passage[]): PageAction[] {
  if (turn.subjects.length === 2) {
    const action = comparisonAction(turn.corpus, turn.subjects as MethodId[], turn.topic, turn.context);
    return action ? [action] : [];
  }
  return passages.flatMap((p) => {
    const topic = turn.topic && p.topics.includes(turn.topic) ? turn.topic : turn.topic === "delivery" || turn.topic === "device" ? turn.topic : (p.topics[0] ?? null);
    return actionFor(turn.corpus, p, topic, turn.variant, turn.context) ?? [];
  });
}

/**
 * A second look at a plan, whoever made it. Valid JSON is not enough: each
 * passage, method, version, topic and action has to belong together.
 * Returns the reason a plan is refused, or null.
 */
export function refusePlan(plan: AnswerPlan, turn: Turn): string | null {
  const offered = new Map(turn.candidates.map((p) => [p.id, p]));
  if (new Set(plan.passageIds).size !== plan.passageIds.length) return "repeated passage";
  if (plan.passageIds.some((id) => !offered.has(id))) return "unknown passage";
  if (plan.actionId !== null && !turn.actions.has(plan.actionId)) return "unknown action";
  if (plan.kind === "care") return null;
  if (plan.kind === "command") return turn.commands.some((c) => c === plan.commandId) ? null : "unknown command";
  if (plan.kind === "clarify" || plan.kind === "define") return "not offered this turn";
  if (plan.kind === "unavailable") return turn.sure && turn.candidates.some((p) => p.topics.includes(turn.topic!)) ? "the library does cover this" : null;
  const chosen = plan.passageIds.map((id) => offered.get(id)!);
  if (chosen.length === 0 || chosen.length > 4) return "wrong number of passages";
  const covered = new Set(chosen.map((p) => p.subject));
  if (plan.kind === "compare" ? turn.subjects.length !== 2 || covered.size !== 2 : turn.subjects.length !== 1) return "wrong methods";
  if (turn.variant && chosen.some((p) => !fits(p, turn.variant))) return "wrong version";
  if (turn.sure && turn.topic && !turn.subjects.every((s) => chosen.some((p) => p.subject === s && p.topics.includes(turn.topic!))) && turn.candidates.some((p) => p.topics.includes(turn.topic!))) return "off topic";
  if (plan.actionId !== null && !actionsOf(turn, chosen).some((a) => a.id === plan.actionId)) return "action does not match the passages";
  return null;
}

const bare = (p: Passage) => p.text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** A choice that names one version of a method brings in the others. */
export function withVersions(plan: AnswerPlan, turn: Turn): AnswerPlan {
  if (turn.variant || plan.kind !== "explain") return plan;
  const chosen = plan.passageIds.map((id) => turn.candidates.find((p) => p.id === id)!);
  const first = chosen.find((p) => p.variant);
  if (!first) return plan;
  const have = new Set(chosen.map((p) => p.variant));
  const rest = turn.candidates.filter((p) => p.variant && !have.has(p.variant) && p.section === first.section && p.topics.some((t) => first.topics.includes(t)));
  return { ...plan, passageIds: [...plan.passageIds, ...rest.filter((p, i) => rest.findIndex((o) => o.variant === p.variant) === i).map((p) => p.id)].slice(0, 4) };
}

/** Turns IDs into words. Every sentence shown comes from the library. */
export function compose(plan: AnswerPlan, turn: Turn, via: "local" | "groq", fellBack: boolean): AskReply {
  const { corpus, subjects, context, variant } = turn;
  const chosen = plan.passageIds.map((id) => turn.candidates.find((p) => p.id === id)!);
  const topic = !turn.sure && chosen[0] && !(turn.topic && chosen[0].topics.includes(turn.topic)) ? (chosen[0].topics[0] ?? turn.topic) : (turn.topic ?? null);
  const only = subjects.length === 1 ? subjects[0] : null;
  const shared = { care: null, command: null, via, fellBack, stage: turn.stage, about: aboutOf(corpus, subjects, variant, chosen.some((p) => p.topics.includes(topic!)) ? topic : null), choices: [] };
  const next: AskContext = {
    ...context,
    methodId: only === "cycle" ? context.methodId : only,
    variant,
    topic: topic ?? context.topic,
    phrase: null,
    pair: only === null ? (subjects as MethodId[]) : context.pair,
  };
  if (plan.kind === "unavailable" || chosen.length === 0) {
    const name = only && only !== "cycle" ? corpus.titles[only] : null;
    return {
      ...shared, kind: "unavailable", excerpts: [], deeper: [], deep: false, note: null, action: null, context: next,
      message: subjects.length === 2 ? "Ova’s guides don’t cover that for both methods, so Ova won’t compare them on it." : `Ova’s guide to ${name ? lower(name) : "your cycle"} doesn’t cover that, so Ova won’t guess.`,
      links: [...(name ? [{ label: "Read the whole guide", href: `/birth-controls/${only}` }] : []), { label: "Save it for a visit", href: "/appointment" }],
    };
  }
  const deeper = subjects.flatMap((s) =>
    ofSubject(corpus, s, variant)
      .filter((p) => !chosen.includes(p) && !chosen.some((c) => c.lead.includes(p.text)) && (topic === "how" ? p.section === "What happens in your body" || (p.section === "How it works" && p.topics.length > 0) : topic !== null && p.topics.includes(topic)))
      .filter((p, i, all) => !chosen.some((c) => bare(c) === bare(p)) && all.findIndex((o) => bare(o) === bare(p)) === i && !/:$/.test(p.text) && !p.id.endsWith(".cycle"))
      .filter((p) => turn.words.length === 0 || chosen.every((c) => !turn.words.some((w) => c.words.has(w))) || turn.words.some((w) => p.words.has(w)))
      .filter((p) => !p.plain)
      .sort((a, b) => Number(b.depth === "scientific") - Number(a.depth === "scientific"))
      .slice(0, subjects.length === 2 ? 2 : 4),
  );
  // "It also…" lines already carry the sentence before them.
  const unique = deeper.filter((p) => !deeper.some((o) => o !== p && o.lead.includes(p.text)));
  const action = (plan.actionId ? turn.actions.get(plan.actionId) : null) ?? null;
  return {
    ...shared,
    kind: "answer",
    message: turn.message,
    excerpts: chosen.map((p, i) => excerpt(corpus, p, chosen.slice(0, i))),
    deeper: unique.map((p, i) => excerpt(corpus, p, [...chosen, ...unique.slice(0, i)])),
    deep: turn.detail,
    note: only === "cycle" ? "This is one example cycle. It can’t predict yours." : null,
    action,
    links: topic === "sideEffects" && only && only !== "cycle" ? [{ label: "When to get help", href: `/birth-controls/${only}#${only}-help` }] : topic === "eligibility" && only && only !== "cycle" ? [{ label: "Save questions for a visit", href: `/appointment?method=${only}` }] : [],
    context: next,
  };
}

/** Hands a suggested command to the page, which checks it against the picture. */
export const commandReply = (request: AskRequest, stage: AskReply["stage"], command: string): AskReply => ({ ...blank(request, stage), kind: "command", command: command as Suggestible, via: "groq", context: request.context });

/** Steps aside. The page adds the care links, which need no server. */
export const careReply = (request: AskRequest, stage: AskReply["stage"], care: CareKind, via: "local" | "groq" = "local"): AskReply => ({ ...blank(request, stage), kind: "care", care, via });
