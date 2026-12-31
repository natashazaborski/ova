import type { MethodId } from "../content/ids";
import type { TopicId } from "./types";

/** Everyday ways of asking, most specific first. The first match wins. */
const ASKED: [TopicId, RegExp][] = [
  ["delivery", /\b(get|gets|got|getting|go|goes|enter|enters|absorb\w*|travel\w*|reach\w*|end up)\b.{0,30}\b(body|blood|bloodstream|system|brain|skin|inside|in me)\b|\babsorb\w*\b|\bthrough (the|my) (skin|wall|gut)\b|\bdelivered\b/],
  ["medicines", /\b(medicines|(other|another|my|any|with) (medicine|medication|drug)|medications|antibiotics?|drugs|interact\w*|st\.? john|supplements?)\b/],
  ["sti", /\b(stis?|stds?|hiv|hpv|herpes|chlamydia|gonorrh\w*|sexually transmitted|infections?\b.{0,20}\bsex)\b/],
  ["missed", /\b(miss(ed|ing)?|forg[eo]t\w*|late|fall(s|en|ing)? off|fell off|come(s)? off|slip(s|ped)? (off|out)|fall(s|en|ing)? out|break|breaks)\b/],
  ["mucus", /\bmucus\b/],
  ["lining", /\b(lining|endometri\w*)\b/],
  ["ovulation", /\b(ovulat\w*|eggs?|lh|fsh)\b/],
  ["device", /\b(copper (wire|coil|part)|where('?s| is)? (the )?copper|coil|winding|reservoir|which part|wire)\b/],
  ["effectiveness", /\b(effective\w*|how well|how good|fail\w*|chances?|odds|rates?|percent\w*|statistics|numbers?|typical use|reliable|out of 100)\b/],
  ["hormones", /\b(hormon\w*|estrogen|oestrogen|progestin|progesterone|hormone-free)\b/],
  ["pain", /\b(hurts?|painful|pain|sore|procedure|needles?|put in|puts? it in)\b/],
  ["periods", /\b(periods?|bleed\w*|spotting|cramp\w*|cycles?|menstru\w*|flow|heavier|lighter)\b/],
  ["eligibility", /\b(who (can|can'?t|cannot|should|shouldn'?t)|not (use|recommended)|avoid|suitable|check first|breastfeed\w*|smok\w*|migraines?)\b/],
  ["sideEffects", /\b(side effects?|risks?|danger\w*|safe|safety|cause|causes|nausea|headaches?|clots?|cancer|strokes?|moods?|acne|weight|warnings?|problems?)\b/],
  ["duration", /\b(remember\w*|routine|upkeep|(less|more|least|most|much|extra) (work|effort|hassle|bother|to do|to deal with)|day.to.day|how long|how often|lasts?|replace\w*|years|every (day|week|month)|daily|weekly|monthly)\b/],
  ["tradeoffs", /\b(cons|downsides?|disadvantages?|drawbacks?|trade-?offs?|bad (things?|about))\b/],
  ["benefits", /\b(pros|benefits?|advantages?|upsides?|good (things?|about))\b/],
  ["how", /\b(how (does|do|is|are|did|can)|works?|mechanism|prevents?|stops?|what do(es)? .{1,40} do\b|what (actually |really |then )?happens)\b/],
  ["what", /\b(what (is|are|'?s)|what'?s|tell me about|describe)\b/],
];

export const clean = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

/** "The hormonal IUD" is a name, not a question about hormones. */
export const findTopic = (question: string): TopicId | null => {
  const text = question.replace(/\bhormon\w* (iud|coil)s?\b/g, "iud");
  return ASKED.find(([, r]) => r.test(text))?.[0] ?? null;
};

/** Names people use. A pill or an IUD on its own could mean two methods. */
const NAMES: [RegExp, MethodId[], variant?: string][] = [
  [/\b(emergency|morning.after)\b.{0,20}\bcopper\b|\bcopper\b.{0,30}\bemergency\b/, ["emergency"], "emergency.copper"],
  [/\bplan b\b/, ["emergency"], "emergency.levonorgestrel"],
  [/\b(ulipristal|ella)\b/, ["emergency"], "emergency.ulipristal"],
  [/\b(emergency (contracepti\w+|pills?|options?)|morning.after( pill)?|ecp?)\b/, ["emergency"]],
  [/\bhormon\w* (iud|coil)\b|\b(mirena|kyleena|liletta)\b/, ["hormonal-iud"]],
  [/\bcopper(?: iud| coil| t)?\b/, ["copper-iud"]],
  [/\biuds?\b/, ["copper-iud", "hormonal-iud"]],
  [/\b(norethindrone)\b/, ["mini-pill"], "mini-pill.norethindrone"],
  [/\b(drospirenone|slynd)\b/, ["mini-pill"], "mini-pill.drospirenone"],
  [/\b(mini.?pills?|progestin.only pills?|pop)\b/, ["mini-pill"]],
  [/\b(combined (pills?|oral)|coc)\b/, ["combined-pill"]],
  [/\bpills?\b/, ["combined-pill", "mini-pill"]],
  [/\b(patch|patches|evra|xulane)\b/, ["patch"]],
  [/\b(rings?|nuvaring)\b/, ["ring"]],
  [/\b(shots?|injections?|depo\w*|depo-provera)\b/, ["shot"]],
  [/(?<!\bto |\bcan |\bcannot |\bcan't )\bimplants?\b|\b(nexplanon|rod)\b/, ["implant"]],
  [/\b(internal|female) condoms?\b/, ["condoms"], "condoms.internal"],
  [/\b(external|male) condoms?\b/, ["condoms"], "condoms.external"],
  [/\bcondoms?\b/, ["condoms"]],
  [/\b(tubal|steriliz\w*|sterilis\w*|tubes tied|permanent)\b/, ["permanent"]],
];

export type Named = { sure: MethodId[]; either: MethodId[][]; variant: string | null; /** What is left once the names are taken out. */ rest: string };

/** Reads method names out of a question, using each stretch of words once. */
export function findMethods(question: string): Named {
  let rest = question;
  const found: Named = { sure: [], either: [], variant: null, rest: "" };
  for (const [pattern, ids, variant] of NAMES) {
    for (let match = pattern.exec(rest); match; match = pattern.exec(rest)) {
      rest = `${rest.slice(0, match.index)} · ${rest.slice(match.index + match[0].length)}`;
      if (ids.length > 1) found.either.push(ids);
      else if (!found.sure.includes(ids[0])) found.sure.push(ids[0]);
      if (variant) found.variant = found.variant && found.variant !== variant ? null : variant;
    }
  }
  found.rest = rest;
  return found;
}

/** Words that name a version when one method offers several. */
const VARIANT_WORDS: Partial<Record<MethodId, [string, RegExp][]>> = {
  "mini-pill": [["mini-pill.norethindrone", /\b(norethindrone|older)\b/i], ["mini-pill.drospirenone", /\b(drospirenone|slynd)\b/i]],
  condoms: [["condoms.external", /\b(external|male)\b/i], ["condoms.internal", /\b(internal|female)\b/i]],
  emergency: [["emergency.levonorgestrel", /\b(levonorgestrel|plan b)\b/i], ["emergency.ulipristal", /\bulipristal\b/i], ["emergency.copper", /\bcopper\b/i]],
  permanent: [["permanent.blocked", /\b(blocked|closed)\b/i], ["permanent.removed", /\b(removed|removing)\b/i]],
};
/** The one version a piece of text is about, or null when it covers more. */
export function variantIn(methodId: MethodId, text: string): string | null {
  const hits = VARIANT_WORDS[methodId]?.filter(([, r]) => r.test(text)) ?? [];
  return hits.length === 1 ? hits[0][0] : null;
}

const SMALL = new Set(
  "a about actually all also am an and any anything are as at be because been both but by can cause causes could did do does doing done either else ever for from get gets give go goes happen happens has have having help her here him how i if in into is it it's its just kind know like main make makes many may me mean means method methods might more most much my need not now of off ok on one ones or other our out over own please really same say should shouldn't show so some someone something still such take takes tell than that that's the their them then there these they thing things this those through to too under until up use used user uses using very want was way we well were what what's when where which while who why will with without work working works would yes you your birth control contraception contraceptive ova explain difference different between compare compared versus vs mention page guide question long often body people person women"
    .split(" "),
);
/** How people type to a chat. Whole words only, and never a medical term. */
const TYPED: Record<string, string> = { wat: "what", wut: "what", wats: "what is", whats: "what is", r: "are", u: "you", ur: "your", hw: "how", y: "why", cuz: "because", bc: "because", preg: "pregnant", prego: "pregnant", preggo: "pregnant", dont: "don't", cant: "can't", doesnt: "doesn't", wont: "won't", isnt: "isn't", im: "i'm", ppl: "people", bcp: "birth control pill" };
/** Everyday names for the same thing. */
const ALSO: [RegExp, string][] = [[/\b(little |small |tiny )?(stick|matchstick)\b/g, "rod"], [/\bsticker\b/g, "patch"], [/\b(get(ting)? )?fat(ter)?\b/g, "gain weight"], [/\bwomb\b/g, "uterus"], [/\b(outside|outer) one\b/g, "external one"], [/\b(inside|inner) one\b/g, "internal one"], [/\bchemicals\b/g, "hormones"], [/\bneck of the uterus\b/g, "cervix"], [/\bthrow(ing)? up\b/g, "vomit"], [/\bzits?|pimples?\b/g, "acne"]];
/** One wrong, missing or extra letter, or two swapped. */
function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, off = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++off > 1) return false;
    if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; }
    else if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else { i++; j++; }
  }
  return off + (a.length - i) + (b.length - j) <= 1;
}
/** Reads past typing slips, so "wat r hormons" finds hormones. Only words Ova explains are guessed at. */
export function plainly(question: string, known: readonly string[]): string {
  const words = question.replace(/[A-Za-z][A-Za-z'’]*/g, (w) => {
    const low = w.toLowerCase().replace(/’/g, "'");
    if (Object.hasOwn(TYPED, low)) return TYPED[low];
    if (low.length < 5 || known.includes(low)) return w;
    return known.find((k) => k.length >= 5 && k[0] === low[0] && near(low, k)) ?? w;
  });
  return ALSO.reduce((t, [r, to]) => t.replace(r, to), words);
}

/** The words that carry the question, lightly stemmed. */
export function keywords(text: string): string[] {
  const words = clean(text).replace(/\b(price|pricey|expensive|cheap|afford\w*)\b/g, "cost").replace(/\bwomb\b/g, "uterus").replace(/\b(hurts?|sore)\b/g, "painful").match(/[a-z][a-z'-]+|\d+/g) ?? [];
  return [...new Set(words.filter((w) => !SMALL.has(w) && w.length > 2).map(stem))];
}
export const stem = (w: string) => (w.length > 4 ? w.replace(/'s$/, "").replace(/(ies)$/, "y").replace(/(ing|ed|es|s|ful)$/, "") : w.replace(/s$/, ""));
