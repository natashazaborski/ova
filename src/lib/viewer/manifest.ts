import type { SubjectId, TargetId, ViewId } from "../visual/registry";

/**
 * The 3D scene manifest: which files, meshes, camera positions and label
 * points belong to each scene. Plain data, with no Three.js, so the rest of
 * the app can check a request before anything is drawn.
 *
 * Units are centimetres. Front is +z. The person faces the viewer, so their
 * left is +x.
 */
export type Vec3 = [number, number, number];
export type ModelFile = "anatomy" | "device-copper" | "device-hormonal";
export type CameraPose = { position: Vec3; target: Vec3 };
export type Sketch3dSubject = "copper-iud" | "hormonal-iud" | "anatomy";

export type ScenePart = {
  meshes: string[];
  /** Where a label line touches the part. */
  anchor: Vec3;
  views: ViewId[];
  /** Camera distance used by Focus. */
  distance: number;
};

type SceneSpec = {
  /** Scene ID shared with the content draft and later phases. */
  sceneId: string;
  device: ModelFile | null;
  parts: Partial<Record<TargetId, ScenePart>>;
  poses: Partial<Record<ViewId, CameraPose>>;
  /** The drawing to show if this scene cannot load. */
  fallback: { subject: SubjectId; view: ViewId };
};

export const REVIEW = {
  status: "schematic-draft",
  note: "Original schematic geometry. Shape, scale and placement need clinical review.",
} as const;

export const poseFrom = (target: Vec3, direction: Vec3, distance: number): CameraPose => {
  const l = Math.hypot(...direction);
  return { target, position: direction.map((v, i) => target[i] + (v / l) * distance) as Vec3 };
};

const BOTH: ViewId[] = ["object", "body"];
const BODY: ViewId[] = ["body"];
const ALL: ViewId[] = ["body", "cutaway"];

const DEVICE_POSES: SceneSpec["poses"] = {
  object: poseFrom([0, 0.98, 0.08], [0.42, 0.16, 1], 12.6),
  body: poseFrom([0, 0.55, 0], [0.2, 0.1, 1], 21.5),
};

const uterus: ScenePart = { meshes: ["uterus_whole", "uterus_section"], anchor: [0.9, 4.45, 0.95], views: ALL, distance: 20 };
const lining: ScenePart = { meshes: ["lining_usual", "lining_thin"], anchor: [-1.5, 2.75, 0.52], views: BODY, distance: 13 };
const tubeLeft: ScenePart = { meshes: ["tube_left"], anchor: [5.6, 5.0, 1.0], views: ALL, distance: 15 };
const ovaryLeft: ScenePart = { meshes: ["ovary_left"], anchor: [4.8, 2.2, 0.5], views: ALL, distance: 14 };
const vagina: ScenePart = { meshes: ["vagina_whole", "vagina_section"], anchor: [1.42, -4.4, 0.4], views: ALL, distance: 17 };
const canal: ScenePart = { meshes: ["cervical_canal"], anchor: [0.36, -1.2, 0.3], views: BODY, distance: 11 };
const cervixWall: ScenePart = { meshes: ["cervix_whole", "cervix_section"], anchor: [0.85, -1.0, 0.34], views: ALL, distance: 12 };
const mirror = (part: ScenePart, mesh: string): ScenePart => ({ ...part, meshes: [mesh], anchor: [-part.anchor[0], part.anchor[1], part.anchor[2]] });

const aroundDevice = {
  lining,
  uterus: { ...uterus, views: BODY },
  tube: { ...tubeLeft, meshes: ["tube_left", "tube_right"], views: BODY, distance: 26 },
  ovary: { ...ovaryLeft, meshes: ["ovary_left", "ovary_right"], views: BODY, distance: 26 },
  vagina: { ...vagina, views: BODY },
};
const deviceParts = {
  frame: { meshes: ["frame"], anchor: [-0.85, 3.06, 0.38] as Vec3, views: BOTH, distance: 8 },
  stem: { meshes: ["stem"], anchor: [0.05, 2.78, 0.33] as Vec3, views: BOTH, distance: 7 },
  threads: { meshes: ["threads_free", "threads_placed"], anchor: [0.03, -0.35, 0.05] as Vec3, views: BOTH, distance: 9 },
};

export const SCENES: Record<Sketch3dSubject, SceneSpec> = {
  "copper-iud": {
    sceneId: "uterus-copper",
    device: "device-copper",
    parts: {
      ...deviceParts,
      ...aroundDevice,
      coil: { meshes: ["coil"], anchor: [0.12, 1.75, 0.22], views: BOTH, distance: 8 },
      "cervix-wall": { ...cervixWall, meshes: ["cervix_whole", "cervix_section", "cervical_canal"], views: BODY },
    },
    poses: DEVICE_POSES,
    fallback: { subject: "copper-iud", view: "object" },
  },
  "hormonal-iud": {
    sceneId: "uterus-hormonal",
    device: "device-hormonal",
    parts: {
      ...deviceParts,
      ...aroundDevice,
      reservoir: { meshes: ["reservoir"], anchor: [0.2, 1.75, 0.24], views: BOTH, distance: 8 },
      cervix: canal,
      "cervix-wall": { ...cervixWall, views: BODY },
    },
    poses: DEVICE_POSES,
    fallback: { subject: "hormonal-iud", view: "object" },
  },
  anatomy: {
    sceneId: "general-anatomy",
    device: null,
    parts: {
      uterus,
      lining: { ...lining, views: ["cutaway"] },
      cervix: { ...cervixWall, meshes: ["cervix_whole", "cervix_section", "cervical_canal"] },
      vagina,
      "ovary-left": ovaryLeft,
      "ovary-right": mirror(ovaryLeft, "ovary_right"),
      "tube-left": tubeLeft,
      "tube-right": mirror(tubeLeft, "tube_right"),
    },
    poses: {
      body: poseFrom([0, -0.75, 0], [0, 0.02, 1], 35),
      cutaway: poseFrom([0, -0.75, 0], [0.1, 0.08, 1], 33),
    },
    fallback: { subject: "anatomy", view: "body" },
  },
};

export const ANGLED: CameraPose = poseFrom([0, -0.75, 0], [0.62, 0.24, 1], 35);

/** Named angles, at the same distance the view opens with. */
export function presetPose(subject: Sketch3dSubject, view: ViewId, to: "front" | "angled" | "back"): CameraPose | undefined {
  const start = SCENES[subject].poses[view];
  if (!start || to === "front") return start;
  if (subject === "anatomy") return ANGLED;
  const distance = Math.hypot(...start.position.map((v, i) => v - start.target[i]));
  return poseFrom(start.target, to === "back" ? [-0.4, 0.14, -1] : [0.95, 0.24, 0.8], distance);
}

export const has3d = (subject: string): subject is Sketch3dSubject => Object.hasOwn(SCENES, subject);

export function findPart(subject: SubjectId, targetId: string | null | undefined): ScenePart | null {
  if (!targetId || !has3d(subject)) return null;
  const { parts } = SCENES[subject];
  return Object.hasOwn(parts, targetId) ? (parts[targetId as TargetId] ?? null) : null;
}

export const showsSection = (subject: SubjectId, view: ViewId) => (subject === "anatomy" ? view === "cutaway" : view === "body");

/** Files a view needs. A device on its own does not fetch the anatomy. */
export function filesFor(subject: Sketch3dSubject, view: ViewId): ModelFile[] {
  const { device } = SCENES[subject];
  return [...(view === "object" ? [] : (["anatomy"] as const)), ...(device ? [device] : [])];
}

export function isMeshShown(mesh: string, subject: SubjectId, view: ViewId, thinLining: boolean): boolean {
  const section = showsSection(subject, view);
  if (["frame", "stem", "coil", "reservoir"].includes(mesh)) return subject !== "anatomy";
  if (mesh === "threads_free") return view === "object";
  if (mesh === "threads_placed") return subject !== "anatomy" && view === "body";
  if (view === "object") return false;
  if (mesh.endsWith("_whole")) return !section;
  if (mesh === "lining_usual") return section && !thinLining;
  if (mesh === "lining_thin") return section && thinLining;
  if (mesh.endsWith("_section") || mesh === "cervical_canal") return section;
  return true;
}

/** The part a tapped mesh stands for, in this scene and view. */
export function targetForMesh(subject: SubjectId, view: ViewId, mesh: string): TargetId | null {
  if (!has3d(subject)) return null;
  for (const [id, part] of Object.entries(SCENES[subject].parts)) {
    if (part.meshes.includes(mesh) && part.views.includes(view)) return id as TargetId;
  }
  return null;
}
