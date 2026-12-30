import type { PairSpec, SceneId } from "@/lib/explainer/steps";
import type { Scene } from "../kit";

type Load = (pair?: PairSpec) => Promise<Scene>;

/**
 * Scenes load one group at a time, when a figure needs them.
 *
 * The drawings are unreviewed. next.config.ts swaps this file for
 * `no-scenes.ts` in every production build, so none of them can ship. The
 * release check scans the build to prove it.
 */
export const SCENES: Partial<Record<SceneId, Load>> = {
    "combined-route": () => import("./hormones").then((m) => m.combinedPill),
    "patch-skin-route": () => import("./hormones").then((m) => m.patch),
    "ring-wall-route": () => import("./hormones").then((m) => m.ring),
    "science-combined": () => import("./hormones").then((m) => m.sciencePill),
    "science-patch": () => import("./hormones").then((m) => m.sciencePatch),
    "science-ring": () => import("./hormones").then((m) => m.scienceRing),
    "science-shot": () => import("./hormones").then((m) => m.scienceShot),
    "science-implant": () => import("./hormones").then((m) => m.scienceImplant),
    "mini-norethindrone": () => import("./hormones").then((m) => m.miniNorethindrone),
    "mini-drospirenone": () => import("./hormones").then((m) => m.miniDrospirenone),
    "shot-depot": () => import("./hormones").then((m) => m.shot),
    "implant-arm": () => import("./hormones").then((m) => m.implant),
    "iud-hormonal-local": () => import("./iuds").then((m) => m.hormonalIud),
    "iud-copper-local": () => import("./iuds").then((m) => m.copperIud),
    "emergency-copper": () => import("./iuds").then((m) => m.emergencyCopper),
    "condom-external": () => import("./routes").then((m) => m.condomExternal),
    "condom-internal": () => import("./routes").then((m) => m.condomInternal),
    "tubal-blocked": () => import("./routes").then((m) => m.tubalBlocked),
    "tubal-removed": () => import("./routes").then((m) => m.tubalRemoved),
    "emergency-levonorgestrel": () => import("./routes").then((m) => m.emergencyLevonorgestrel),
    "emergency-ulipristal": () => import("./routes").then((m) => m.emergencyUlipristal),
    compare: (pair) => import("./compare").then((m) => m.compareScene(pair!)),
    "cycle-timeline": () => import("./cycle").then((m) => m.cycle),
  };
