import type { Cue, PairSpec } from "../explainer/steps";
import { fitToWords, type ExplainerStep } from "../explainer/steps";
import type { ExplainerContent, ExplainerStepText } from "../explainer/captions";
import type { Track } from "../explainer/tracks";
import { readCues } from "../explainer/tracks";
import type { MethodId } from "./ids";
import { CRITERIA, type Criterion, type Plain, type PlainBeat } from "./plain";
import type { Library, Method } from "./schema";

export type PairRow = { criterion: Criterion; lens: string; beat: string; a: string; b: string };
export type PairStory = {
  a: MethodId;
  b: MethodId;
  /** "The combined pill or the copper IUD?" uses these. */
  titles: [string, string];
  takeaway: string;
  question: string;
  /** One line per method, for each thing both guides cover. */
  rows: PairRow[];
  film: ExplainerContent;
};

const order = (library: Library, a: MethodId, b: MethodId): [MethodId, MethodId] => {
  const at = (id: MethodId) => library.methods.find((m) => m.id === id)!.order;
  return at(a) <= at(b) ? [a, b] : [b, a];
};
/** The film's name. The same two methods always have the same one. */
export function pairKey(plain: Plain, library: Library, a: MethodId, b: MethodId): string {
  if (plain.compare.scripts[`${a}|${b}`]) return `${a}|${b}`;
  if (plain.compare.scripts[`${b}|${a}`]) return `${b}|${a}`;
  return order(library, a, b).join("|");
}

/** The part of the professional guide that a fragment rests on. */
export function sectionText(method: Method, section: string): string {
  if (section === "Summary") return method.displayDraft.summary;
  if (section === "Hormones") return method.displayDraft.hormoneFieldRaw;
  return { ...method.inDepth.sections, ...method.simple.sections }[section as "Pros"] ?? "";
}

const BEAT = 8;
/** Which picture a beat shows for one method. */
const pictureKey = (plain: Plain, id: MethodId, picture: PlainBeat["criterion"]) => (picture === "recap" || picture.startsWith("delivery") ? id : (plain.compare.fragments[id]?.[picture as Criterion].key ?? id));

/**
 * One story about two methods. Three pairs have a full script. The rest are
 * built from one checked line per method and topic, so the order they were
 * chosen in cannot change a fact. Returns null when a pair has too little in
 * common to compare, such as emergency contraception.
 */
export function pairStory(plain: Plain, library: Library, idA: MethodId, idB: MethodId, find?: (id: string, script: string[]) => Track | null): PairStory | null {
  if ([idA, idB].some((id) => !library.methods.some((m) => m.id === id))) return null;
  const key = pairKey(plain, library, idA, idB);
  const [a, b] = key.split("|") as [MethodId, MethodId];
  const { fragments, same, lead, lenses, scripts, recap } = plain.compare;
  const fa = fragments[a], fb = fragments[b];
  if (!fa || !fb || a === b) return null;
  const script = scripts[key];
  const say = (c: Criterion) => {
    const both = fa[c].key === fb[c].key ? same[c][fa[c].key] : null;
    return `${lead[c]} ${both ?? `${fa[c].say} ${fb[c].say}`}`;
  };
  // A beat about procedures says nothing useful when neither has one.
  const covered = CRITERIA.filter((c) => c !== "procedure" || fa[c].key !== "none" || fb[c].key !== "none");
  const beats: PlainBeat[] = script?.beats ?? [
    ...covered.map((c) => ({ id: c, criterion: c, name: { routine: "What to remember", procedure: "Getting started", periods: "Periods", hormones: "Hormones" }[c], say: say(c) })),
    { id: "recap", criterion: "recap" as const, name: "What matters to you", say: recap },
  ];
  const words = beats.map((x) => x.say);
  const track = find?.(key, words) ?? null;
  const cues: Cue[] | null = track && readCues(track.cues, beats.map((x) => x.id));
  const steps = fitToWords(
    beats.map((x, i): ExplainerStep & { name: string } => ({ id: x.id, name: x.name, anchor: null, start: i * BEAT, end: (i + 1) * BEAT, from: i * BEAT, to: (i + 1) * BEAT, still: i * BEAT + 7.4 })),
    words,
    cues,
  );
  const spec: PairSpec = { a, b, beats: beats.map((x) => ({ picture: x.criterion, a: x.a ?? pictureKey(plain, a, x.criterion), b: x.b ?? pictureKey(plain, b, x.criterion) })) };
  const titles: [string, string] = [plain.guides[a].title, plain.guides[b].title];
  const passages = (id: MethodId, c: Criterion) => fragments[id]![c].sources.map((s) => ({ text: `${library.methods.find((m) => m.id === id)!.displayDraft.title}: ${sentence(sectionText(library.methods.find((m) => m.id === id)!, s.section), s.quote)}`, passageId: null }));
  const about = (x: PlainBeat): Criterion[] => (CRITERIA.includes(x.criterion as Criterion) ? [x.criterion as Criterion] : x.criterion === "recap" ? [] : ["hormones"]);
  return {
    a,
    b,
    titles,
    takeaway: script?.takeaway ?? takeawayOf(fa, fb, same),
    question: script?.question ?? "What would each of these be like for me, day to day?",
    rows: CRITERIA.map((c) => ({ criterion: c, lens: lenses[c], beat: beats.find((x) => x.id === c || x.criterion === c)?.id ?? "", a: fa[c].say, b: fb[c].say })),
    film: {
      id: key,
      methodId: a,
      variant: null,
      level: "simple",
      sceneId: "compare",
      duration: steps[steps.length - 1].end,
      steps,
      target3d: {},
      note: "Pictures show the kind of change, not an amount. Bodies vary.",
      review: "draft",
      pair: spec,
      title: `${titles[0]} and ${lower(titles[1])}`,
      description: `${titles[0]} is on the left and ${lower(titles[1])} is on the right, all the way through. Each part shows both of them doing the same thing: ${beats.map((x) => x.name.toLowerCase()).join(", ")}.`,
      text: beats.map((x): ExplainerStepText => ({ id: x.id, caption: x.say, events: [], passages: about(x).flatMap((c) => [...passages(a, c), ...passages(b, c)]) })),
      track: cues ? track : null,
      references: [],
    },
  };
}

export const lower = (title: string) => title.replace(/^(The|An?|Condoms|Tubal|Emergency)\b/, (w) => w.toLowerCase());

type Fragments = NonNullable<Plain["compare"]["fragments"][MethodId]>;
/** The clearest everyday difference, in the guides' own checked lines. */
function takeawayOf(a: Fragments, b: Fragments, same: Plain["compare"]["same"]): string {
  const first = (["routine", "periods", "hormones", "procedure"] as const).find((c) => a[c].key !== b[c].key);
  if (!first) return same.routine[a.routine.key] ?? a.routine.say;
  return `${firstSentence(a[first].say)} ${firstSentence(b[first].say)}`;
}
const firstSentence = (text: string) => text.split(/(?<=\.) /)[0];
const sentence = (text: string, quote: string) => text.split(/\n|(?<=\.) (?=[A-Z])/).find((s) => s.includes(quote))?.replace(/^- /, "") ?? "";
