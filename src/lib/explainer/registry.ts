import type { Anchor, Explainer, SceneId } from "./steps";

/**
 * Every animated explanation: which scene, and where each step sits in the
 * drawing's own time. The words set the pace (see `fitToWords`). Step names,
 * captions and sources are draft medical text, so they live in content/drafts
 * and reach the page only through the server.
 */
type StepInput = [id: string, anchor: Anchor | null, end: number, still?: number];

function explainer(id: string, methodId: Explainer["methodId"], sceneId: SceneId, steps: StepInput[], extra: Partial<Pick<Explainer, "variant" | "target3d" | "note" | "level">> = {}): Explainer {
  let start = 0;
  const built = steps.map(([stepId, anchor, end, still = end - 0.5]) => {
    const step = { id: stepId, anchor, start, end, still, from: start, to: end };
    start = end;
    return step;
  });
  return {
    id,
    methodId,
    variant: null,
    level: "simple",
    sceneId,
    duration: start,
    steps: built,
    target3d: {},
    note: "Simplified and enlarged. Time is sped up.",
    review: "draft",
    ...extra,
  };
}

/** The five methods that work through the blood tell one story the same way. */
const throughBlood = (first: string): StepInput[] => [
  [first, "delivery", 7, 5.4],
  ["messenger", "act", 13.5, 12.6],
  ["ovary", "effect", 20.5, 19.4],
  ["outcome", "effect", 28, 26.5],
];
const SCIENCE: StepInput[] = [
  ["usual", null, 11, 8.9],
  ["quiet", "act", 18.5, 17.4],
  ["ovary", "effect", 25, 24],
  ["thicker", "effect", 33, 32],
];
const science = (methodId: Explainer["methodId"], sceneId: SceneId) =>
  explainer(`${methodId}.science`, methodId, sceneId, SCIENCE, { level: "science", note: "One made-up example. The line shows a pattern, not amounts. Bodies vary." });

const TIMELINE = "An example only. The line has no dates, because everyone’s timing differs.";

export const EXPLAINERS: Explainer[] = [
  explainer("combined-pill", "combined-pill", "combined-route", throughBlood("gut")),
  explainer("patch", "patch", "patch-skin-route", throughBlood("skin")),
  explainer("ring", "ring", "ring-wall-route", throughBlood("wall")),
  explainer("shot", "shot", "shot-depot", throughBlood("depot")),
  explainer("implant", "implant", "implant-arm", throughBlood("arm")),
  science("combined-pill", "science-combined"),
  science("patch", "science-patch"),
  science("ring", "science-ring"),
  science("shot", "science-shot"),
  science("implant", "science-implant"),
  explainer("mini-pill.norethindrone", "mini-pill", "mini-norethindrone", [
    ["gut", "delivery", 4.4, 3.2],
    ["mucus", "act", 9.8],
    ["ovary", "effect", 14.8],
  ], { variant: "Norethindrone" }),
  explainer("mini-pill.drospirenone", "mini-pill", "mini-drospirenone", [
    ["gut", "delivery", 4.4, 3.2],
    ["mucus", "act", 9.8],
    ["ovary", "effect", 14.8],
  ], { variant: "Drospirenone" }),
  explainer("hormonal-iud", "hormonal-iud", "iud-hormonal-local", [
    ["place", "delivery", 4.4, 3.6],
    ["mucus", "act", 9.4],
    ["lining", "effect", 12.8],
    ["ovary", "effect", 16.6],
  ], { target3d: { place: "reservoir", mucus: "cervix", lining: "lining", ovary: "ovary" } }),
  explainer("copper-iud", "copper-iud", "iud-copper-local", [
    ["wire", "delivery", 4.6, 3.9],
    ["sperm", "act", 10],
    ["meet", "effect", 14.6],
  ], { target3d: { wire: "coil", sperm: "coil", meet: "tube" } }),
  explainer("condoms.external", "condoms", "condom-external", [
    ["place", "delivery", 4.4],
    ["hold", "act", 9.2],
    ["effect", "effect", 13.8],
  ], { variant: "External" }),
  explainer("condoms.internal", "condoms", "condom-internal", [
    ["place", "delivery", 4.4],
    ["hold", "act", 9.2],
    ["effect", "effect", 13.8],
  ], { variant: "Internal" }),
  explainer("emergency.levonorgestrel", "emergency", "emergency-levonorgestrel", [
    ["time", "delivery", 4.8],
    ["delay", "act", 10],
    ["limit", "effect", 14.6],
  ], { variant: "Plan B type pill", note: TIMELINE }),
  explainer("emergency.ulipristal", "emergency", "emergency-ulipristal", [
    ["time", "delivery", 4.8],
    ["delay", "act", 10],
    ["limit", "effect", 14.6],
  ], { variant: "Ulipristal", note: TIMELINE }),
  explainer("emergency.copper", "emergency", "emergency-copper", [
    ["place", "delivery", 4.4],
    ["sperm", "act", 9.8],
    ["meet", "effect", 14.4],
  ], { variant: "Copper IUD" }),
  explainer("permanent.blocked", "permanent", "tubal-blocked", [
    ["tubes", "delivery", 4.2],
    ["stop", "act", 9.4],
    ["effect", "effect", 14],
  ], { variant: "Tubes blocked", note: "Simplified and enlarged. The surgery itself is not shown." }),
  explainer("permanent.removed", "permanent", "tubal-removed", [
    ["tubes", "delivery", 4.2],
    ["stop", "act", 9.4],
    ["effect", "effect", 14],
  ], { variant: "Tubes removed", note: "Simplified and enlarged. The surgery itself is not shown." }),
  explainer("cycle", "cycle", "cycle-timeline", [
    ["period", null, 5.6, 3.4],
    ["ready", null, 13, 12.2],
    ["ovulation", null, 17.4, 16.4],
    ["waiting", null, 26, 21.5],
  ], { note: "One made-up example, without a pregnancy. Real cycles vary, and so does the day of ovulation. This does not predict yours." }),
];

export const explainersFor = (methodId: Explainer["methodId"]) => EXPLAINERS.filter((e) => e.methodId === methodId);
