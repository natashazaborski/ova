/**
 * Runs before anything else, in the browser and again on the server, with no
 * model and no network. It is not triage: it cannot tell how serious
 * something is. It only notices when someone may be describing themselves,
 * and then steps aside for real care.
 *
 * Every pattern and message here needs clinical review before release.
 */
export type CareKind = "urgent" | "soon" | "personal";

/** Typed in a hurry. Only spellings that change nothing else. */
const HURRIED: [RegExp, string][] = [
  [/\b(cant|cnt|carnt|can not|cannt|cudnt|couldnt|couldn't)\b/g, "can't"], [/\b(dont|dnt)\b/g, "don't"], [/\bim\b/g, "i'm"], [/\bive\b/g, "i've"], [/\b(wont)\b/g, "won't"],
  [/\b(breth|breeth|breathe?|breath|breathing|breathin)\b/g, "breathe"], [/\bchst\b/g, "chest"], [/\b(stomache|stomch|tummy)\b/g, "stomach"], [/\b(hurst|hurtin|hurtz|hurt)\b/g, "hurts"], [/\bheadach\b/g, "headache"], [/\brn\b/g, "right now"], [/\b(swolen|swollin)\b/g, "swollen"], [/\bbleedin\b/g, "bleeding"],
];
/** Someone living through it, not reading about it. */
const LIVING = [
  /\b(i|we|she|he|they)\s*(have|has|had|got|get|keep|feel|felt|am|is|are|can'?t|cannot|just|started|think|took|passed|fainted|was|were|might)\b/,
  /\b(i'?m|i'?ve|she'?s|he'?s|they'?re|we'?re)\b/,
  /\b(my|her|his|their)\s+([a-z]+\s+){0,3}(leg|calf|arm|chest|head|headache|belly|stomach|abdomen|vision|eye|eyes|face|breathing|pain|bleeding|period|side)\b/,
  /\b(friend|partner|girlfriend|wife|sister|daughter)\s+(has|is|just|can'?t|fainted|collapsed)\b/,
  /\b(right now|help me|this morning|since (yesterday|last|this))\b/,
];

const SYMPTOMS = [
  /\bchest\b.{0,20}\b(pain|hurt|hurts|hurting|tight|tightness|pressure)\b|\b(pain|pressure|tightness)\b.{0,12}\bchest\b/,
  /\b(can'?t|cannot|barely|hardly|trouble|hard to|struggling to|difficulty|difficult to)\s+(breathe|catch my breathe)\b|\bshort(ness)? of breathe\b|\bbarely breathe\b/,
  /\b(leg|calf)\b.{0,40}\b(swollen|swelling|swelled|painful|hurts|pain|red|hot)\b|\bswollen\b.{0,20}\b(leg|calf)\b/,
  /\b(worst|sudden|severe|thunderclap)\b.{0,25}\bheadache\b|\bheadache\b.{0,30}\b(sudden|severe|worst|unbearable)\b/,
  /\b(can'?t see|lost my (sight|vision)|losing my (sight|vision)|sudden(ly)? blind|vision (loss|went|is gone|gone))\b/,
  /\b(numb|numbness|can'?t move|face is drooping|drooping|slurred|can'?t speak|one side)\b/,
  /\b(severe|terrible|unbearable|worst|sharp|extreme|really bad|so much)\b.{0,30}\b(belly|stomach|abdominal|abdomen|pelvic|lower|tummy)\b.{0,15}\b(pain|cramps|cramping)?\b/,
  /\b(belly|stomach|abdominal|pelvic|tummy)\b.{0,25}\b(severe|unbearable|agony)\b/,
  /\b(soaking|soaked|gushing|haemorrhag\w*|hemorrhag\w*|bleeding (a lot|heavily|so much|through|won'?t stop))\b/,
  /\b(faint(ed|ing)?|passed out|passing out|collapsed|seizure)\b/,
  /\b(suicidal|kill myself|end my life|hurt myself|want to die|overdose[d]?)\b/,
  /\b(ectopic)\b/,
];

/** "I don't have chest pain", "I feel fine", "I can breathe OK". */
const FINE = /\b(don't|do not|didn't|never|no longer|not) (have|had|having|get|got|feel|felt|any)\b|\bi (feel|am|'?m) (fine|ok|okay|good|well)\b|\bi'm (fine|ok|okay|good|well)\b|\bcan breathe (fine|ok|okay|normally|well)\b|\bjust (curious|asking|wondering|reading)\b/;
/** "What would I do if I got chest pain?" */
const WHAT_IF = /\b(if|in case|what if|suppose|imagine|would)\b.{0,30}\b(i|someone|she|he|they|you)\b.{0,12}\b(had|got|get|have|has|gets|were|was|felt|feel)\b/;
/** "Can the patch cause chest pain?" and "What does “chest pain” mean?" */
const LEARNING = [
  /^(what|which|why|how|when|where|does|do|can(?!'t)|could|is|are|would)\b(?!.*\b(i'?m|i am|i have|i'?ve|my|i can'?t|i feel|i got|i keep)\b)/,
  /\b(i (read|heard|saw|was told|learned|am reading|'?m reading|'?m studying|am studying)|the (guide|page|site|leaflet) says?|it says)\b(?!.*\b(i (have|feel|got|can'?t|am having)|i'?m having|my (leg|chest|head|belly|stomach|calf|vision))\b)/,
];

/** A mishap where time matters, but not a medical emergency. */
const SOON = /\b(condom|patch|ring|iud|pill)\b.{0,25}\b(broke|burst|ripped|tore|split|slipped off|came off|fell (off|out)|came out)\b|\b(unprotected sex|had sex without|didn'?t use (a condom|protection|anything)|forgot (the|a|to use a) condom|came inside me)\b/;
const RECENT = /\b(i|we|my|me|us|our)\b|\b(last night|yesterday|today|this morning|just now|hours ago|days ago)\b/;

const PERSONAL = [
  /\b(which|what)\b.{0,40}\b(should i|do i|is (best|right|better|safest) for me|would (you|suit)|suits? me|for someone like me)\b/,
  /\bshould i\b/,
  /\b(recommend|best|right|safe|suitable|okay|ok|good)\b.{0,25}\bfor me\b/,
  /\b(can|may|could) i\b.{0,20}\b(use|take|get|have|start|stop|switch|skip|double|keep)\b/,
  /\bam i\b.{0,20}\b(pregnant|eligible|allowed|protected|safe|at risk|able)\b/,
  /\b(will|would|could|can|did) i\b.{0,12}\b(be|get|become|still be)\b.{0,8}\b(pregnant|protected)\b/,
  /\bmy\b.{0,20}\b(medical history|condition|doctor|diagnosis|medication|medicine|migraines?|blood pressure|prescription)\b/,
  /(?<!\b(after|when|if|once|before|until|while|every time|each time|and|or|do|did|would|should) )\bi (have|had|take|smoke)\b(?! (a |another |one more )?(question|idea|look|\d+(\.\d+)? ?(%|percent)|chance))/,
  /\bi(?: am| was|'m) (taking|on|diagnosed)\b/,
  /\bi('?ve)? (missed|forgot|skipped|vomited|threw up|am late|was late)\b/,
  /\b(how many|what dose|how much)\b.{0,25}\b(should|do|can) i\b/,
  /\b(diagnose|prescribe)\b/,
];
/** An IUD or an implant is never taken out at home. A ring or a patch is, by design. */
const HOME = /\b(take|taking|pull|pulling|get|getting|remove|removing|cut|dig|yank)\b.{0,40}\b(myself|by myself|on my own|at home|without (a|the|my) (doctor|clinic|nurse|clinician))\b/;
const PLACED = /\b(iuds?|coil|implant|rod|nexplanon|mirena|kyleena)\b/;
/** "Can I remove it myself?" is about the method, so it stays a general question. */
const GENERAL = /\bcan i\b.{0,30}\b(see|feel|remove it|take it out|insert)\b/;

const clean = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
/** Words inside quotation marks are being discussed, not reported. */
const unquoted = (text: string) => text.replace(/["“][^"”]*["”]/g, " ");

export function checkCare(question: string, methodId: string | null = null): CareKind | null {
  const text = HURRIED.reduce((t, [r, to]) => t.replace(r, to), clean(unquoted(question)));
  const learning = LEARNING.some((r) => r.test(text));
  const symptom = SYMPTOMS.some((r) => r.test(text));
  const crisis = /\b(suicidal|kill myself|end my life|want to die|(can'?t|barely|hardly) breathe|call 911|collapsed)\b/.test(text) && !learning && !FINE.test(text) && !WHAT_IF.test(text);
  // Any doubt about someone who is unwell now goes to real help. A plain "I'm fine" or "what if" does not.
  const now = /\b(right now|help me|this morning|since (yesterday|last|this))\b/.test(text);
  if (crisis || (symptom && !learning && !((FINE.test(text) || WHAT_IF.test(text)) && !now) && LIVING.some((r) => r.test(text)))) return "urgent";
  if (SOON.test(text) && RECENT.test(text) && !/^what (happens|if)\b/.test(text)) return "soon";
  const placed = PLACED.test(text) || (/\b(it|this|that)\b/.test(text) && (methodId === "implant" || Boolean(methodId?.endsWith("-iud"))));
  if (HOME.test(text) && placed) return "personal";
  if (!GENERAL.test(text) && PERSONAL.some((r) => r.test(text))) return "personal";
  return null;
}

/** Said in Ova's own voice. It makes no claim about what is wrong. */
export const CARE_COPY: Record<CareKind, { title: string; body: string }> = {
  urgent: {
    title: "This needs a person, not a website",
    body: "Ova can’t check symptoms or tell you what is causing them. If it could be an emergency, call 911 now. Health811 can connect you with a nurse at any hour.",
  },
  soon: {
    title: "Talk to someone soon",
    body: "Emergency contraception is time-sensitive, and Ova can’t tell you which option fits. A pharmacist, a clinic or Health811 can help you now.",
  },
  personal: {
    title: "That depends on you",
    body: "Ova explains how methods work. It can’t choose one for you or tell you what to do in your situation. A clinician or pharmacist can.",
  },
};
