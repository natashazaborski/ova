import type { MethodId } from "../content/ids";

/**
 * What each illustration can show, and which sentence of the guide supports
 * it. This file holds IDs and short names only. The sentence itself is looked
 * up on the server, so unreviewed wording never enters the client bundle.
 *
 * A 3D viewer or an assistant can replace the drawing and keep these IDs.
 */
export type ViewId = "object" | "body" | "cutaway";
/** A method, or the general model on the Anatomy page. */
export type SubjectId = MethodId | "anatomy";
export type TargetId =
  | "device"
  | "coil"
  | "reservoir"
  | "external"
  | "internal"
  | "ovary"
  | "tube"
  | "uterus"
  | "lining"
  | "cervix"
  | "vagina"
  | "frame"
  | "stem"
  | "threads"
  | "cervix-wall"
  | "ovary-left"
  | "ovary-right"
  | "tube-left"
  | "tube-right";
export type SectionId = "how" | "cycle" | "numbers";
export type TopicId = "device" | "cycle";

/** Source headings in the in-depth guide that a target may quote. */
export type PassageSource = "How it works" | "What happens in your body" | "Why side effects happen" | "The numbers";

export type VisualTarget = {
  id: TargetId;
  name: string;
  /** Text of the button in the guide. */
  action: string;
  view: ViewId;
  section: SectionId;
  source: PassageSource;
  /** Finds the supporting sentence. Kept to a word or two. */
  find: RegExp;
};

export type ExtraPart = { id: TargetId; name: string; view: ViewId; section: SectionId };

export type MethodVisual = {
  sceneId: string;
  views: Partial<Record<ViewId, string>>;
  targets: VisualTarget[];
  topics: Partial<Record<TopicId, TargetId>>;
  /** Parts that exist only in 3D. The guide has no sentence about them. */
  extras?: ExtraPart[];
  /** The guide says this method thins the lining. */
  thinLining?: boolean;
};

const target = (
  id: TargetId,
  name: string,
  section: SectionId,
  source: PassageSource,
  find: RegExp,
  view: ViewId = "body",
): VisualTarget => ({ id, name, action: `Show the ${name.toLowerCase()}`, view, section, source, find });

const ovary = (find: RegExp, source: PassageSource = "How it works") => target("ovary", "Ovaries", "how", source, find);
const mucus = () => target("cervix", "Cervical mucus", "how", "How it works", /cervical mucus/);
const lining = (find: RegExp, section: SectionId = "how", source: PassageSource = "How it works") =>
  target("lining", "Uterine lining", section, source, find);
const object = (name: string, find: RegExp, source: PassageSource = "What happens in your body") =>
  target("device", name, "how", source, find, "object");

const hormonal = (sceneId: string, objectView: string, device: VisualTarget, ovaryFind: RegExp, ovarySource?: PassageSource): MethodVisual => ({
  sceneId,
  views: { object: objectView, body: "In the body" },
  targets: [device, ovary(ovaryFind, ovarySource), mucus(), lining(/thins the/)],
  topics: { device: "device", cycle: "ovary" },
  thinLining: true,
});

const extra = (id: TargetId, name: string, view: ViewId = "body"): ExtraPart => ({ id, name, view, section: "how" });
const DEVICE_EXTRAS = [extra("frame", "T-shaped frame", "object"), extra("stem", "Stem", "object"), extra("threads", "Threads", "object")];
const AROUND_IUD = [extra("uterus", "Uterus"), extra("tube", "Fallopian tubes"), extra("vagina", "Vagina")];

export const VISUALS: Record<SubjectId, MethodVisual> = {
  anatomy: {
    sceneId: "general-anatomy",
    views: { body: "Whole", cutaway: "Cutaway" },
    targets: [],
    topics: {},
    extras: [
      extra("uterus", "Uterus"),
      extra("lining", "Uterine lining", "cutaway"),
      extra("cervix", "Cervix"),
      extra("vagina", "Vagina"),
      extra("ovary-left", "Left ovary"),
      extra("ovary-right", "Right ovary"),
      extra("tube-left", "Left fallopian tube"),
      extra("tube-right", "Right fallopian tube"),
    ],
  },
  "copper-iud": {
    sceneId: "uterus-copper",
    views: { object: "Device", body: "In context" },
    targets: [
      target("coil", "Copper wire", "how", "How it works", /harmful to/, "object"),
      ovary(/ovulation carries/),
      lining(/reaction in/, "cycle", "Why side effects happen"),
    ],
    topics: { device: "coil", cycle: "lining" },
    extras: [...DEVICE_EXTRAS, ...AROUND_IUD, extra("cervix-wall", "Cervix")],
  },
  "hormonal-iud": {
    sceneId: "uterus-hormonal",
    views: { object: "Device", body: "In context" },
    targets: [
      target("reservoir", "Hormone reservoir", "how", "How it works", /releases progestin/, "object"),
      mucus(),
      ovary(/still ovulate/),
      lining(/very thin/, "cycle", "Why side effects happen"),
    ],
    topics: { device: "reservoir", cycle: "lining" },
    extras: [...DEVICE_EXTRAS, ...AROUND_IUD, extra("cervix-wall", "Cervix")],
    thinLining: true,
  },
  "combined-pill": hormonal("pill-pack", "Pill pack", object("Pill", /swallowed pill/), /no egg/),
  patch: hormonal("patch-skin", "Patch", object("Patch", /through the skin/), /no egg/),
  "mini-pill": hormonal("mini-pill-pack", "Pill pack", object("Pill", /There is no/, "How it works"), /stop ovulation/),
  shot: hormonal("shot-schedule", "Injection", object("Injection", /in the muscle/), /no egg/),
  implant: hormonal("upper-arm", "Rod", object("Rod", /rod releases/), /LH rise,/),
  ring: {
    ...hormonal("ring-position", "Ring", object("Ring", /vaginal wall/), /no egg/),
    views: { object: "Ring", body: "In place" },
  },
  condoms: {
    sceneId: "barrier-pair",
    views: { object: "Both types" },
    targets: [
      { ...target("external", "External condom", "numbers", "The numbers", /external condoms/, "object") },
      { ...target("internal", "Internal condom", "numbers", "The numbers", /external condoms/, "object") },
    ],
    // The guide describes no change to the cycle, so there is nothing to draw.
    topics: { device: "external" },
  },
  emergency: {
    sceneId: "options-timeline",
    views: { object: "Pill", body: "In the body" },
    targets: [object("Emergency pill", /timing matters/), ovary(/delay ovulation/)],
    topics: { device: "device", cycle: "ovary" },
  },
  permanent: {
    sceneId: "tubal-pathway",
    views: { body: "The tubes" },
    targets: [
      { ...target("tube", "Fallopian tubes", "how", "How it works", /tubes carry/) },
      ovary(/ovaries stay/, "What happens in your body"),
    ],
    topics: { device: "tube", cycle: "ovary" },
  },
};

export const defaultView = (methodId: SubjectId): ViewId => (VISUALS[methodId].views.object ? "object" : "body");

export function findTarget(methodId: SubjectId, targetId: string | null | undefined): VisualTarget | null {
  return VISUALS[methodId].targets.find((t) => t.id === targetId) ?? null;
}

export function findExtra(subject: SubjectId, targetId: string | null | undefined): ExtraPart | null {
  return VISUALS[subject].extras?.find((t) => t.id === targetId) ?? null;
}
