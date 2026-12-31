import type { Corpus } from "./corpus";
import type { Fact, Facts } from "./facts";
import { clean, findMethods, findTopic, keywords, variantIn } from "./topics";
import type { AskReply, AskRequest, TopicId } from "./types";
import type { MethodId } from "../content/ids";
import { openTurn, present, type Written } from "./write";

/**
 * Ova's own answer when its guides have no line for a question, and for
 * words somebody pointed at. It quotes one or two facts and writes nothing.
 * It works with no service, so it is also what a person gets if one fails.
 */
const WORD: [RegExp, string][] = [
  [/\bovar(y|ies)\b/, "ovary"], [/\bovulat\w*/, "ovulation"], [/\bestrogen\b/, "estrogen"], [/\bprogestins?\b/, "progestin"], [/\bprogesterone\b/, "progesterone"], [/\bpituitary\b/, "pituitary"], [/\b(lh|luteini[sz]ing)\b/, "lh"], [/\b(fsh|follicle.stimulating)\b/, "fsh"],
  [/\b(stis?|stds?|sexually transmitted)\b/, "sti"], [/\blining\b|\bendometrium\b/, "lining"], [/\bcervi(x|cal)\b|\bmucus\b/, "mucus"], [/\b(uterus|womb)\b/, "uterus"], [/\bsperm\b/, "sperm"], [/\b(fallopian|tubes?)\b/, "tubes"], [/\b(shortness of breath|breath\w*)\b/, "breath"], [/\bclots?\b/, "clot"], [/\bspotting\b/, "spotting"], [/\bectopic\b/, "ectopic"], [/\bhormones?\b/, "hormone"], [/\beggs?\b/, "egg"],
];
/** What a word has to do with a method: the fact to add after its meaning. */
const LINK: Record<string, string[]> = { ovary: ["how", "ovulation"], ovulation: ["how", "ovulation"], hormone: ["hormones"], sti: ["sti"], lining: ["lining"], mucus: ["mucus"], lh: ["signal"], fsh: ["signal"], pituitary: ["signal"], egg: ["how", "ovulation"] };
/** Nothing of its own to look for: "what is this even?", "where is it?" */
const POINTER = /\b(this|it|that|these|they|them|word)\b|\bstand for\b|\beven\b/;
const COMPARE = /\b(same|different|difference|differ|versus|vs|like the|compared?|than|instead)\b/;

export function recall(request: AskRequest, corpus: Corpus, facts: Facts, stage: "draft" | "reviewed", /** "sure" answers only what it is certain about, for when the guides have an answer too. */ how: "sure" | "any"): AskReply | null {
  const { context } = request, question = clean(request.question);
  const turn = openTurn({ ...request, history: undefined }, corpus, facts, stage);
  const by = (id: string) => facts.facts.find((f) => f.id === id);
  const about = (id: string) => facts.facts.filter((f) => f.about === id);
  const wordsIn = (text: string) => WORD.filter(([r]) => r.test(text)).map(([, w]) => w);
  const own = context.methodId ?? (context.on.length === 1 ? context.on[0] : null);

  const answer = (list: (Fact | undefined)[], topic: TopicId | null = null): AskReply | null => {
    const used = [...new Set(list.filter((f): f is Fact => Boolean(f)))].slice(0, 3);
    if (!used.length) return null;
    // The same last step as a written answer, so pictures, links and memory work alike.
    used.forEach((f, i) => turn.offered.set(`q${i}`, f));
    const said: Written = { kind: "answer", reply: "", facts: used.map((_, i) => `q${i}`), picture: null, about: [], topic: topic ?? used[0].topics[0], next: [], command: null };
    return { ...present(said, turn), via: "local", chat: null };
  };

  // Asking for their own day. No picture of a cycle can tell them.
  if (/\b(what|which) (day|date)\b|\bwhen (will|do|am|should) i\b/.test(question) && /\b(ovulat\w*|eggs?|fertile)\b/.test(question)) return answer([by("body.nodate"), by("body.fertile")], "ovulation");

  /* A word they pointed at, or one that is all they asked about. */
  const phrase = context.phrase ? clean(context.phrase) : "", pointed = phrase && phrase.split(" ").length <= 5 ? wordsIn(phrase)[0] : undefined;
  const asked = wordsIn(question), bare = keywords(question).filter((w) => !/^(word|stand|even|itself|exactly|wat|read|label|warn|fine|feel|look|say)/.test(w));
  const word = pointed && (POINTER.test(question) || bare.length <= 1) ? pointed : asked.length === 1 && /\b(what|define|mean\w*|explain|stand for)\b/.test(question) && bare.length <= 2 + (asked[0] === "breath" ? 3 : 0) ? asked[0] : undefined;
  if (word) {
    const other = asked.find((w) => w !== word);
    if (new Set([word, other]).has("fsh") && new Set([word, other]).has("lh")) return answer([by("body.fsh-lh")], "hormones");
    if (word === "breath") return answer([by("body.breath"), by("body.er")], "sideEffects");
    const link = own ? (LINK[word] ?? []).map((k) => by(`${own}.${k}`)).find(Boolean) : undefined;
    // "Is this the patch itself?" is about the method's own line for that word.
    const mine = own ? by(`${own}.${word}`) : undefined;
    return answer(mine ? [by(`body.${word}`), mine] : [by(`body.${word}`), other ? by(`body.${other}`) : link], word === "sti" ? "sti" : null);
  }
  const named = findMethods(question), [first, second] = turn.subjects;
  // From the start to the end, for "what happens after I take this?"
  if (/\bwhat (actually |really |then )?happens\b.{0,20}\b(after|when|once|if)\b/.test(question) && first && (named.sure.length === 0 || named.sure.length === 1) && !context.phrase && !/\b(miss\w*|forg\w*|late|stop\w*|break|breaks|fall\w*|slip\w*|vomit\w*)\b/.test(question)) return answer([about(first).find((f) => f.topics.includes("delivery")), by(`${first}.how`)], "how");

  // "It goes on my skin, so how can it reach my ovaries?" wants the whole way, not one end of it.
  if (first && /\b(how|why)\b/.test(question) && /\b(skin|arm|muscle|gut|stomach|swallow\w*|vagina|blood\w*|sticker|there)\b/.test(question) && /\b(ovar\w*|eggs?|ovulat\w*|brain|pregnan\w*)\b/.test(question)) return answer([about(first).find((f) => f.topics[0] === "delivery") ?? about(first).find((f) => f.topics.includes("delivery")), by(`${first}.signal`) ?? by(`${first}.how`)], "how");
  // A slip is answered from that method's own label.
  if (first && findTopic(question) === "missed") {
    const own = about(first).filter((f) => f.topics[0] === "missed" && (!f.variant || !context.variant || f.variant === context.variant)), late = /\blate|forg|miss/.test(question), off = /\boff|out\b/.test(question);
    const fit = own.filter((f) => (late ? /\blate\b|\bmissed\b/.test(f.says) : off ? /\b(off|out)\b/.test(f.says) : true));
    if (fit.length) return answer(fit, "missed");
  }

  /* Two kinds of one method, or two methods, side by side. */
  if (COMPARE.test(question) && first) {
    const kinds = [...new Set(about(first).flatMap((f) => (f.variant ? [f.variant] : [])))];
    const spoken = variantIn(first, question);
    if (kinds.length > 1 && spoken && named.sure.every((m) => m === first)) return answer(kinds.filter((v) => v === spoken || v === context.variant || kinds.length === 2).map((v) => about(first).find((f) => f.variant === v)!));
  }
  if (how === "any" && turn.subjects.includes("emergency") && /\b(year|win|wins|better|best|effective\w*|rank)\b/.test(question)) return answer([by("emergency.year")], "effectiveness");
  if (how === "any" && COMPARE.test(question) && first && second) {
    const topic = findTopic(question) ?? (/\b(better|best|easier|easiest)\b/.test(question) ? "duration" : "delivery");
    const pick = (m: MethodId) => about(m).find((f) => f.topics[0] === topic) ?? about(m).find((f) => f.topics.includes(topic)) ?? about(m)[0];
    return answer([pick(first), pick(second)], topic);
  }

  /* The closest fact, if it is close enough to be an answer. */
  const NUMBERS: Record<string, string> = { ten: "10", one: "1", two: "2", three: "3", five: "5" };
  const wants = keywords(question.replace(/\b(ten|one|two|three|five)\b/g, (w) => `${w} ${NUMBERS[w]}`)).filter((w) => !["effect", "guide", "ova"].includes(w)), topic = findTopic(question);
  const pool = first ? [...about(first), ...(named.sure.length ? [] : about("body"))] : about("body");
  const names = new Set(keywords(turn.subjects.map((s) => `${s.replace("-", " ")} ${corpus.titles[s]}`).join(" ")));
  const scored = pool
    .map((f) => {
      const text = new Set(keywords(f.says)), hits = wants.filter((w) => text.has(w) && !names.has(w)).length;
      return { f, hits, s: hits * 3 + (topic && f.topics.includes(topic) ? 2 : 0) + (context.variant && f.variant === context.variant ? 1 : 0) - (f.variant && f.variant !== context.variant ? 1 : 0) };
    })
    .filter((r) => r.hits > 0)
    .sort((a, b) => b.s - a.s);
  const content = wants.filter((w) => !names.has(w));
  // "Where is the copper?" wants a place, so it goes to the fact about the thing itself.
  const place: Fact | undefined = /^where\b|\bwhere('s| is| does| do| are)\b/.test(question) && first ? about(first).filter((f) => f.topics.includes("device")).map((f) => ({ f, n: wants.filter((w) => new Set(keywords(f.says)).has(w)).length * 2 + (f.topics[0] === "device" ? 1 : 0) })).filter((r) => r.n > 1).sort((a, b) => b.n - a.n)[0]?.f : undefined;
  if (place && topic !== "delivery") return answer([place], "device");
  const best = scored[0];
  // Two or more of their own words in one fact, when no usual topic fits, beats a nearby sentence.
  if (how === "sure" && topic === "effectiveness" && /\bweigh\w*|\bkg\b|\bpounds?\b|\blbs?\b/.test(question) && best && best.f.about === first && best.f.topics.includes("effectiveness") && !/\.(numbers|perfect|correct)$/.test(best.f.id)) return answer([best.f], topic);
  if (how === "sure") return best && !topic && best.hits >= 2 && best.f.about === first ? answer([best.f]) : null;
  // Pain, risks and medicines are never answered with something merely close.
  if (topic && ["pain", "sideEffects", "medicines", "eligibility"].includes(topic) && best && best.hits < 2 && !best.f.topics.includes(topic)) return null;
  if (!best || (best.hits < 2 && content.length > 2) || best.hits / Math.max(1, content.length) < 0.34) return null;
  return answer([best.f], topic && best.f.topics.includes(topic) ? topic : null);
}
