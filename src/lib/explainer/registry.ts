import type { Anchor, Explainer, SceneId } from "./steps";

/**
 * Every animated explanation: which scene, how long, and its named steps.
 * Step names, captions and sources are draft medical text, so they live in
 * content/drafts and reach the page only through the server.
 */
type StepInput = [id: string, anchor: Anchor | null, end: number, still?: number];

function explainer(id: string, methodId: Explainer["methodId"], sceneId: SceneId, steps: StepInput[], extra: Partial<Pick<Explainer, "variant" | "target3d" | "note">> = {}): Explainer {
  let start = 0;
  const built = steps.map(([stepId, anchor, end, still = end - 0.5]) => {
    const step = { id: stepId, anchor, start, end, still };
    start = end;
    return step;
  });
  return {
    id,
    methodId,
    variant: null,
    sceneId,
    duration: start,
    steps: built,
    target3d: {},
    note: "Simplified and enlarged. Time is sped up.",
    review: "draft",
    ...extra,
  };
}

export const EXPLAINERS: Explainer[] = [
  explainer("combined-pill", "combined-pill", "combined-route", [
    ["gut", "delivery", 5.2, 4.2],
    ["brain", "act", 10.2],
    ["ovary", "effect", 14.4],
  ]),
  explainer("patch", "patch", "patch-skin-route", [
    ["skin", "delivery", 5.2, 4.4],
    ["brain", "act", 10.2],
    ["ovary", "effect", 14.4],
  ]),
  explainer("ring", "ring", "ring-wall-route", [
    ["wall", "delivery", 6, 5],
    ["brain", "act", 10.8],
    ["ovary", "effect", 14.8],
  ]),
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
  explainer("shot", "shot", "shot-depot", [
    ["depot", "delivery", 5.6, 4.4],
    ["brain", "act", 10.4],
    ["ovary", "effect", 14.6],
  ]),
  explainer("implant", "implant", "implant-arm", [
    ["arm", "delivery", 5.6, 4.6],
    ["brain", "act", 10.2],
    ["ovary", "effect", 13.2],
    ["mucus", "effect", 17.4],
  ]),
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
  ], { variant: "Levonorgestrel", note: "An example only. The line has no dates, because everyone’s timing differs." }),
  explainer("emergency.ulipristal", "emergency", "emergency-ulipristal", [
    ["time", "delivery", 4.8],
    ["delay", "act", 10],
    ["limit", "effect", 14.6],
  ], { variant: "Ulipristal", note: "An example only. The line has no dates, because everyone’s timing differs." }),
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
