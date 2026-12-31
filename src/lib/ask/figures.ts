import { publishedFor, type Effect, type Figure } from "../content/effectiveness";
import type { MethodId } from "../content/ids";
import type { Corpus } from "./corpus";
import { clean, findMethods, findTopic, keywords } from "./topics";
import type { AskReply, AskRequest, Excerpt, Last } from "./types";

/**
 * Questions that are only about how well a method works. The figures and the
 * arithmetic come from the site's one set of records, so no model is asked
 * and nothing can be misquoted. Anything with more to it is left alone.
 */
const THE: Record<MethodId, string> = { "combined-pill": "the combined pill", patch: "the patch", ring: "the ring", "mini-pill": "the mini pill", shot: "the shot", implant: "the implant", "hormonal-iud": "the hormonal IUD", "copper-iud": "the copper IUD", condoms: "condoms", emergency: "emergency contraception", permanent: "tubal surgery" };
/** What gets forgotten. */
const SHORT: Partial<Record<MethodId, string>> = { "combined-pill": "pill", patch: "patch", ring: "ring", "mini-pill": "pill", shot: "shot" };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const nameOf = (e: Effect) => (e.label ? e.label.toLowerCase() : THE[e.method]);
const is = (e: Effect) => (e.method === "condoms" ? "are" : "is");

/** Asking to hear the same number another way. */
const AS_PERCENT = /\b(percent\w*|per cent)\b|%/;
const AS_PEOPLE = /\b(out of (100|a hundred|how many)|how many (people|women|pregnanc\w*)|(in|as) people|actual (people|numbers?)|per 100)\b/;
const CORRECT = /\b(perfect\w*|correct\w*|proper\w*|exact\w*|flawless\w*|never (miss|forget|mess)\w*|(use|used|do|did|take|took|wear) it (all )?(right|perfectly)|right every time|no mistakes?|without mistakes?)\b/;
const TYPICAL = /\b(typical\w*|real life|real world|everyday use|normal(ly)? use|most people)\b/;
/** "Is that my chance every time?" A year for a group is not one night for a person. */
const ONE_TIME = /\b((each|every|one|single|per) (time|act|month|week|day|night)|(each|every) time (i|we|you|someone)?|per (month|week|day|time)|just once|one night)\b/;
const ABOUT = /\b(effective\w*|success|fail\w*|works? (the )?(best|better)|how (well|good|reliable)|reliab\w*|odds|chances?|likely|likelihood|rate|(getting|get|gets|got|become|becoming) pregnant|pregnancy (rate|risk|chance)|risk of (getting )?pregnan\w*|protect\w* (against|from) pregnan\w*|accura\w*)\b/;
const MOST = /\b(most|best|highest|top|better|more|stronge\w+)\b/;
const MEANING = /\b(what (does|do|is|s|are)|what's|meaning|mean|means|define|explain)\b/;
/** Words that belong to the question itself. Anything else means there is more to answer. */
const PLAIN_WORDS = new Set(keywords("effective effectively effectiveness efficacy success successful fail fails failure rate rates work works working well good reliable reliability odds chance chances likely likelihood percent percentage percentages percents per cent hundred number numbers figure figures statistic statistics people women prevent prevents preventing prevention pregnancy pregnancies pregnant getting become becoming typical typically perfect perfectly correct correctly proper properly exact exactly right real life world everyday normal normally use user first year yearly annual annually overall actual actually times every each single month week day night time once most best highest better more risk protect protects protection against accurate accuracy instead terms form higher lower high low only just enough perfect written say give put convert version compared both together other birth control method methods option options average mistakes mistake sex doing okay please again still then sure really stand bout about wait mean means so if that it whats hows according total number"));

const SPAN = /\b((over|after|in) )?(two|three|four|five|ten|\d+|several|many) years\b|\blong run\b|\bover time\b/;
const SLIPPED = /\b(late|miss(ed|ing)?|forg[eo]t\w*|skip\w*|fell off|came off)\b/;
/** `alone` is for when no service can help, so a near miss gets a plain answer too. */
export function answerFigures(request: AskRequest, corpus: Corpus, stage: "draft" | "reviewed", alone = request.mode === "local"): AskReply | null {
  const { context, history = [] } = request, { effects } = corpus;
  if (context.phrase || !Object.keys(effects).length) return null;
  const question = clean(request.question), named = findMethods(question), rest = named.rest;
  const last = context.last ?? null, before = history.at(-1)?.a ?? "";
  // What the talk was about: the state first, then the last answer's own words.
  const onFigures = context.topic === "effectiveness" || (!context.topic && /\b(in 100|% effective)\b/.test(before));
  const once = ONE_TIME.test(rest) && !CORRECT.test(rest) && (/\d|%|\b(that|this|it|chance\w*|odds|risk|likely|pregnan\w*)\b/.test(rest)), form = AS_PERCENT.test(rest) ? "percent" as const : AS_PEOPLE.test(rest) ? "people" as const : null;
  const basis = CORRECT.test(rest) ? "correct" as const : TYPICAL.test(rest) ? "typical" as const : null;
  const about = ABOUT.test(rest);
  const here = context.methodId ?? (context.on.length === 1 ? context.on[0] : null), mine = here ? effects[here] : null;
  const tell = (text: string, basis: "typical" | "correct" = "typical") => answer(request, stage, text, mine!.map((e) => [e, pick(e, basis)]), [here!], corpus, { methods: [here!], basis, form: null, facts: [], depth: "simple" });
  // One late dose is not a year of use, so there is no honest number for it.
  if (mine && !named.sure.length && !CORRECT.test(rest) && (form || about) && (SLIPPED.test(rest) || (context.topic === "missed" && form))) {
    const reply = tell(`There’s no percentage for that. The yearly numbers are averages for a big group, so they can’t show what one late or missed ${SHORT[here!] ?? "dose"} does. The leaflet, a pharmacist or 811 can tell you what to do next.`);
    return { ...reply, context: { ...reply.context, topic: "missed" } };
  }
  const bare = keywords(rest).filter((w) => !PLAIN_WORDS.has(w) && !w.includes("'") && !/^\d+(\.\d+)?$/.test(w));
  if (mine && onFigures && here !== "permanent" && SPAN.test(rest) && bare.every((w) => /^(year|over|two|three|four|five|ten|several|many|long|run)/.test(w))) return tell(`These numbers cover the first year only. I don’t have a figure for ${THE[here!]} over several years, and a one-year number can’t be stretched to fit.`);
  if (alone && mine?.[0].correct && onFigures && !named.sure.length && bare.length === 0 && /\bwhy\b/.test(rest)) return tell(`Because typical use counts real life, including the odd mistake. ${cap(THE[here!])} ${mine[0].method === "condoms" ? "are" : "is"} ${mine.map((e) => `about ${e.typical.effective} effective with typical use and ${e.correct!.effective} with correct use every time${e.label ? ` (${e.label.toLowerCase()})` : ""}`).join(", and ")}. Correct use means ${lower(mine[0].means)}`);
  if (alone && mine && form && context.topic && !onFigures && bare.length === 0 && !about && !basis) return tell(`I only have percentages for how well it works. ${say(mine, "typical", null, false).text}`);
  if (!about && !((form || basis || once) && (onFigures || !context.topic)) && !(named.sure.length && onFigures && keywords(rest).filter((w) => !/^\d/.test(w)).length === 0)) return null;
  // "Does the patch work if I'm on antibiotics?" is a different question.
  if (bare.length) return null;
  // Asked about another topic by name, such as side effects or a missed pill.
  const topic = findTopic(rest);
  if (topic && !["effectiveness", "how", "what", "missed"].includes(topic)) return null;
  // "How does it work?" asks for the way it works, not how well.
  if (!form && !basis && !once && /\bhow (does|do|is|are)\b/.test(rest) && !/\b(effective\w*|well|good|reliable|success\w*|fail\w*|chance\w*|likely|odds|rate|pregnan\w*)\b/.test(rest)) return null;
  // Why it stops a pregnancy is not a number either.
  if (/\b(why|how) (does|do|can|is|are|come)\b.{0,40}\b(prevent|stop|protect)/.test(rest) && !/\bhow (well|effective|good|reliabl\w*)\b/.test(rest)) return null;
  if (/\bwhy\b/.test(rest)) return null;

  const pair = context.on.length === 2 ? context.on : [];
  const other = /\bother (one|method)\b/.test(rest) && context.methodId ? (pair.length ? pair : context.pair).filter((m) => m !== context.methodId) : [];
  const own = named.sure.length || named.either.length ? [...named.sure, ...named.either.flatMap((g) => { const here = g.filter((m) => m === context.methodId || context.on.includes(m)); return named.sure.length === 0 && here.length === 1 ? here : g; })] : [];
  const comparing = /\b(than|both|compared?|versus|vs|which|same|or)\b/.test(question);
  const carried = !own.length && !other.length && !context.methodId && last?.methods.length ? last.methods : [];
  let subjects = [...new Set<MethodId>([...(own.length === 1 && comparing && context.methodId && !/\bwhich\b/.test(question) ? [context.methodId] : []), ...own, ...other, ...(own.length || other.length ? [] : comparing && pair.length && !(once || form) ? pair : context.methodId ? [context.methodId] : carried.length ? carried : pair.length ? pair : context.pair)])];

  /* Which works best, out of all of them. Everyone's figure, and no winner for the person asking. */
  if (!own.length && about && MOST.test(rest) && (/\b(birth control|methods?|options?|all|everything)\b/.test(question) || !subjects.length)) return everyone(corpus, request, stage);
  if (subjects.includes("emergency")) return null;
  if (!subjects.length || subjects.length > 3) return null;
  subjects = subjects.filter((m) => effects[m]);
  if (!subjects.length) return null;

  const variant = named.variant ?? (subjects.length === 1 && context.variant?.startsWith(`${subjects[0]}.`) ? context.variant : null);
  const list = subjects.flatMap((m) => { const all = effects[m]!, kind = all.filter((e) => e.variant === variant); return kind.length ? kind : all; });
  const same = subjects.every((m) => last?.methods.includes(m)) || subjects.every((m) => m === context.methodId);
  // "As a percentage?" keeps the kind of use they were hearing about.
  const kindOfUse = basis ?? ((form || once) && same && onFigures ? (last?.basis ?? "typical") : "typical");
  const again = onFigures && same && history.length + (last ? 1 : 0) > 0;
  const sure100 = /\b100 ?(%|percent)/.test(rest) && /^(so |but |and )*(is|are|does|do|it)\b/.test(question);
  const { text, used } = once ? oneTime(list, kindOfUse, question) : sure100 ? no(say(list, kindOfUse, null, false)) : MEANING.test(rest) && basis && !about ? meaning(list, basis) : say(list, kindOfUse, form, again && form !== null);
  const reply = answer(request, stage, text, used.length ? used : list.map((e) => [e, e.typical]), subjects, corpus, { methods: subjects.slice(0, 2), basis: kindOfUse, form: form ?? (again ? (last?.form ?? null) : null), facts: used.map(([, f]) => f.id).slice(0, 8), depth: "simple" });
  if (variant && subjects.length === 1) reply.context.variant = variant;
  return reply;
}

type Used = [Effect, Figure][];
type Said = { text: string; used: Used };
const pick = (e: Effect, basis: "typical" | "correct"): Figure => (basis === "correct" && e.correct ? e.correct : e.typical);
const about = (s: string) => (/^over /.test(s) ? s : `about ${s}`);
const alsoAbout = (s: string) => (/^under /.test(s) ? s : `about ${s}`);

function say(list: Effect[], basis: "typical" | "correct", form: "percent" | "people" | null, again: boolean): Said {
  const used: Used = list.map((e) => [e, pick(e, basis)]);
  if (list.length > 1) {
    const mixed = list.some((e) => !e.correct), kind = basis === "correct" && list.some((e) => e.correct) ? "with correct use every time" : mixed && list.every((e) => !e.correct) ? "" : "with typical use";
    const alike = used.every(([, f]) => f.effective === used[0][1].effective);
    const names = list.length === 2 ? list.map(nameOf).join(" and ") : `${list.slice(0, -1).map(nameOf).join(", ")} and ${nameOf(list.at(-1)!)}`;
    const head = alike
      ? `They’re about the same. In the first year${kind ? ` ${kind}` : ""}, ${names} are each ${about(used[0][1].effective)} effective.`
      : `In the first year${kind ? ` ${kind}` : ""}, ${used.map(([e, f]) => `${nameOf(e)} ${is(e)} ${about(f.effective)} effective`).join(", and ")}.`;
    const level = used.every(([, f]) => f.people === used[0][1].people);
    const people = !alike && level ? `Either way, ${used[0][1].people} get pregnant.` : alike ? `That means ${used[0][1].people} get pregnant.` : `Out of 100 people, that’s ${used.map(([e, f]) => `${f.people.replace(/ in 100 people$/, "")} pregnant with ${nameOf(e)}`).join(", and ")}.`;
    return { text: `${head} ${people}`, used };
  }
  const e = list[0], f = used[0][1], one = nameOf(e);
  if (basis === "correct" && !e.correct) return { text: `There’s one figure for ${one}, because it doesn’t depend on daily use. ${cap(one)} ${is(e)} ${about(e.typical.effective)} effective in the first year.`, used };
  const kind = !e.correct ? "" : basis === "correct" ? " with correct use every time" : " with typical use";
  if (form === "people") {
    const count = /^about ([\d.]+) in 100 people$/.exec(f.people)?.[1];
    return { text: `${cap(f.people)} get pregnant in the first year${kind}.${count ? ` The other ${100 - Number(count)} don’t.` : ""}`, used };
  }
  if (again) return { text: `That’s ${about(f.effective)} effective in the first year${kind}. The pregnancy rate is ${alsoAbout(f.pregnant)}.`, used };
  if (basis === "correct") return { text: `Used correctly every time, ${one} ${is(e)} ${about(f.effective)} effective in the first year. ${cap(f.people)} get pregnant. ${explain(e)}`, used };
  if (!e.correct) return { text: `${cap(one)} ${is(e)} ${about(f.effective)} effective in the first year. That means ${f.people} using ${e.method === "condoms" ? "them" : "it"} get pregnant.`, used };
  return { text: `With typical use, ${one} ${is(e)} ${about(f.effective)} effective in the first year. That means ${f.people} using ${e.method === "condoms" ? "them" : "it"} get pregnant.`, used };
}
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const explain = (e: Effect) => `That means ${lower(e.means)}`;
const meaning = (list: Effect[], basis: "typical" | "correct"): Said => {
  const e = list[0];
  return { text: basis === "correct" && e.correct ? `It means ${lower(e.means)} Then ${nameOf(e)} ${is(e)} ${about(e.correct.effective)} effective in the first year.` : `Typical use is how people really use it, including the odd mistake. For ${nameOf(e)}, that’s ${about(e.typical.effective)} effective in the first year.`, used: [[e, pick(e, basis)]] };
};
const no = ({ text, used }: Said): Said => ({ text: `No birth control is 100%. ${text}`, used });
const oneTime = (list: Effect[], basis: "typical" | "correct", question: string): Said => {
  const e = list[0], kind = e.correct ? (basis === "correct" ? " of correct use" : " of typical use") : "";
  // "What are the odds in a month?" is not a yes or no question.
  const opening = /^(so |but |and |ok |wait )*(does|do|is|are|it's|that's|would)\b/.test(question) ? "No. That number" : "I can’t work that out. The number I have";
  return { text: `${opening} covers a whole year${kind} across a group of people. It can’t tell you the chance for one ${/\bmonth\b/.test(question) ? "month" : /\bweek\b/.test(question) ? "week" : "time"}.`, used: list.map((x) => [x, pick(x, basis)]) };
};

function everyone(corpus: Corpus, request: AskRequest, stage: "draft" | "reviewed"): AskReply | null {
  const all = Object.values(corpus.effects).flat();
  const high = all.filter((e) => !e.correct), daily = all.filter((e) => e.correct);
  if (!high.length || !daily.length) return null;
  const join = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`);
  const groups = [...new Set(daily.map((e) => e.typical.effective))].map((v) => `${v} for ${join(daily.filter((e) => e.typical.effective === v).map(nameOf))}`);
  const text = `By the numbers, ${join(high.map(nameOf))} are highest, at about 99% or more in the first year. With typical use, it’s about ${join(groups)}. What suits someone depends on more than that number.`;
  return answer(request, stage, text, all.map((e) => [e, e.typical]), [], corpus, { methods: [], basis: "typical", form: "percent", facts: [], depth: "simple" });
}

/** The record behind a figure, as the source it can be checked against. */
export const figureSource = (e: Effect, f: Figure, corpus: Corpus): Excerpt => ({
  passageId: f.id,
  source: `${e.label ?? corpus.titles[e.method]} · How we calculate effectiveness`,
  text: `${cap(nameOf(e))}: ${f.pregnant} get pregnant in the first year${e.correct ? (f === e.correct ? " with correct use every time" : " with typical use") : ""}. 100% minus that is ${f.effective} effective.`,
  who: null, plain: null,
  href: `/birth-controls/${e.method}#${e.method}-numbers`,
  find: [`${f.pregnant} get pregnant`],
  references: publishedFor(f).map(({ title, publisher, url }) => ({ title, publisher, url })),
});

function answer(request: AskRequest, stage: "draft" | "reviewed", text: string, used: Used, subjects: MethodId[], corpus: Corpus, last: Last): AskReply {
  const { context } = request, one = subjects.length === 1 ? subjects[0] : null;
  return {
    kind: "answer", care: null, command: null, via: "local", fellBack: false, stage,
    about: [subjects.map((m) => corpus.titles[m]).join(" and "), "How well it works"].filter(Boolean).join(" · "),
    message: null, chat: { text, next: [], small: false },
    excerpts: used.map(([e, f]) => figureSource(e, f, corpus)),
    deeper: [], deep: false, note: null, action: null, choices: [], links: [],
    context: { ...context, methodId: subjects.length > 1 ? null : (one ?? context.methodId), variant: subjects.length === 1 && context.variant?.startsWith(`${one}.`) ? context.variant : null, topic: "effectiveness", phrase: null, pair: subjects.length === 2 ? subjects : context.pair, can: undefined, last },
  };
}
