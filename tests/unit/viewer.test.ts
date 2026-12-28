import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { toVisualAction } from "@/lib/viewer/actions";
import { layoutLabels } from "@/lib/viewer/labels";
import { createLatest } from "@/lib/viewer/latest";
import { filesFor, findPart, has3d, isMeshShown, SCENES, targetForMesh, type ModelFile, type Sketch3dSubject } from "@/lib/viewer/manifest";
import { findExtra, findTarget, VISUALS } from "@/lib/visual/registry";
import { initialComparison, restingState, visualReducer, type VisualState } from "@/lib/visual/state";

const SUBJECTS = Object.keys(SCENES) as Sketch3dSubject[];
const solid = (id: Sketch3dSubject): VisualState => visualReducer(restingState(id), { type: "mode", mode: "3d" });

describe("scene manifest", () => {
  it.each(SUBJECTS)("%s: every named part has a mesh, and every mesh leads back to it", (subject) => {
    expect(SCENES[subject].sceneId).toBe(VISUALS[subject].sceneId);
    for (const { id } of [...VISUALS[subject].targets, ...(VISUALS[subject].extras ?? [])]) {
      const part = findPart(subject, id);
      expect(part, `${subject}/${id}`).not.toBeNull();
      for (const view of part!.views) {
        const shown = part!.meshes.filter((m) => isMeshShown(m, subject, view, false) || isMeshShown(m, subject, view, true));
        expect(shown.length, `${subject}/${id} in ${view}`).toBeGreaterThan(0);
        for (const mesh of shown) expect(targetForMesh(subject, view, mesh)).toBe(id);
      }
    }
  });

  it("rejects unknown methods, parts and inherited names", () => {
    expect(has3d("patch")).toBe(false);
    expect(findPart("patch", "ovary")).toBeNull();
    expect(findPart("copper-iud", "reservoir")).toBeNull();
    expect(findPart("copper-iud", "constructor")).toBeNull();
    expect(targetForMesh("copper-iud", "object", "reservoir")).toBeNull();
  });

  it("fetches the anatomy only when it is needed", () => {
    expect(filesFor("copper-iud", "object")).toEqual(["device-copper"]);
    expect(filesFor("hormonal-iud", "body")).toEqual(["anatomy", "device-hormonal"]);
    expect(filesFor("anatomy", "body")).toEqual(["anatomy"]);
  });

  it("never shows the whole organ and its section together", () => {
    for (const view of ["body", "cutaway"] as const) expect(isMeshShown("uterus_whole", "anatomy", view, false)).not.toBe(isMeshShown("uterus_section", "anatomy", view, false));
    expect(isMeshShown("lining_thin", "hormonal-iud", "body", true)).toBe(true);
    expect(isMeshShown("lining_usual", "hormonal-iud", "body", true)).toBe(false);
  });
});

describe("3D state", () => {
  it("keeps the view when a chosen part is already visible", () => {
    let s = visualReducer(solid("copper-iud"), { type: "view", view: "body" });
    s = visualReducer(s, { type: "focus", targetId: "coil" });
    expect([s.view, s.targetId]).toEqual(["body", "coil"]);
    expect(visualReducer(solid("copper-iud"), { type: "focus", targetId: "lining" }).view).toBe("body");
  });

  it("clears a part the other device does not have", () => {
    const copper = visualReducer(solid("copper-iud"), { type: "focus", targetId: "coil" });
    const hormonal = visualReducer(copper, { type: "method", methodId: "hormonal-iud" });
    expect(hormonal).toMatchObject({ methodId: "hormonal-iud", mode: "3d", targetId: null, view: "object", missing: false });
  });

  it("keeps a part both devices share, with the view and camera untouched", () => {
    let s = visualReducer(solid("copper-iud"), { type: "focus", targetId: "lining" });
    const camera = s.camera;
    s = visualReducer(s, { type: "method", methodId: "hormonal-iud" });
    expect(s).toMatchObject({ targetId: "lining", view: "body", topic: "cycle" });
    expect(s.camera).toEqual(camera);
  });

  it("moves the camera only when asked", () => {
    const start = solid("anatomy");
    const chosen = visualReducer(start, { type: "focus", targetId: "ovary-left" });
    expect(chosen.camera).toEqual(start.camera);
    expect(visualReducer(chosen, { type: "focus", targetId: "ovary-left", camera: true }).camera).toEqual({ to: "part", count: 1 });
    expect(visualReducer(chosen, { type: "reset" })).toMatchObject({ mode: "3d", targetId: null, camera: { to: "start", count: 1 } });
  });

  it("drops 3D-only parts on the way back to 2D", () => {
    const threads = visualReducer(solid("copper-iud"), { type: "focus", targetId: "threads" });
    expect(threads.targetId).toBe("threads");
    expect(visualReducer(threads, { type: "mode", mode: "2d" })).toMatchObject({ mode: "2d", targetId: null });
    const coil = visualReducer(visualReducer(solid("copper-iud"), { type: "focus", targetId: "coil" }), { type: "view", view: "body" });
    // The drawing shows the coil on the device alone.
    expect(visualReducer(coil, { type: "mode", mode: "2d" })).toMatchObject({ targetId: "coil", view: "object" });
  });

  it("refuses 3D for methods without a model, and unknown parts", () => {
    expect(visualReducer(restingState("patch"), { type: "mode", mode: "3d" })).toMatchObject({ mode: "2d", missing: true });
    expect(visualReducer(solid("copper-iud"), { type: "focus", targetId: "warp-core" })).toMatchObject({ mode: "3d", missing: true, targetId: null });
    expect(initialComparison("copper-iud", "hormonal-iud", "cycle", "hormonal-iud", "3d")).toMatchObject({ mode: "3d", targetId: "lining", methodId: "hormonal-iud" });
  });

  it("translates outside requests into the same reducer", () => {
    const run = (s: VisualState, ...actions: Parameters<typeof toVisualAction>[0][]) => actions.reduce((state, a) => visualReducer(state, toVisualAction(a)), s);
    const s = run(solid("copper-iud"), { type: "setMethod", methodId: "hormonal-iud" }, { type: "setView", view: "context" }, { type: "focusPart", targetId: "lining" });
    expect(s).toMatchObject({ methodId: "hormonal-iud", view: "body", targetId: "lining", camera: { to: "part" } });
    expect(run(s, { type: "resetView" }).targetId).toBeNull();
    expect(run(s, { type: "returnToReading" }).mode).toBe("2d");
    // A view the subject lacks changes nothing.
    expect(run(s, { type: "setView", view: "cutaway" })).toEqual(s);
  });

  it("names 3D-only parts without inventing a description", () => {
    expect(findTarget("copper-iud", "threads")).toBeNull();
    expect(findExtra("copper-iud", "threads")).toMatchObject({ name: "Threads", section: "how" });
  });
});

describe("loading and labels", () => {
  it("ignores a slow load that has been overtaken", async () => {
    const latest = createLatest();
    const got: string[] = [];
    const after = (ms: number, value: string) => () => new Promise<string>((done) => setTimeout(() => done(value), ms));
    const fail = () => got.push("failed");
    await Promise.all([latest.run(after(30, "copper"), (v) => got.push(v), fail), latest.run(after(5, "hormonal"), (v) => got.push(v), fail)]);
    expect(got).toEqual(["hormonal"]);
    const late = latest.run(() => Promise.reject(new Error("gone")), (v) => got.push(v), fail);
    latest.cancel();
    await late;
    expect(got).toEqual(["hormonal"]);
  });

  it("keeps labels apart and inside the frame", () => {
    const points = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, x: i % 2 ? 80 : 320, y: 200 + i }));
    const placed = layoutLabels(points, { width: 400, top: 70, bottom: 320, gap: 42 });
    for (const side of ["left", "right"]) {
      const ys = placed.filter((p) => p.side === side).map((p) => p.labelY);
      ys.forEach((y, i) => i && expect(y - ys[i - 1]).toBeGreaterThanOrEqual(42));
      expect(Math.max(...ys)).toBeLessThanOrEqual(320);
    }
  });
});

const DIR = "content/drafts/models";
describe.skipIf(!existsSync(DIR))("built models", () => {
  const meshesIn = (file: ModelFile) => {
    const bytes = readFileSync(`${DIR}/${file}.glb`);
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8"));
    return { size: bytes.length, names: (json.nodes as { name: string }[]).map((n) => n.name) };
  };
  it.each(SUBJECTS)("%s: every mesh in the manifest exists, within the size budget", (subject) => {
    const files = [...new Set([...filesFor(subject, "body"), ...filesFor(subject, "object")])].map(meshesIn);
    const names = files.flatMap((f) => f.names);
    for (const part of Object.values(SCENES[subject].parts)) for (const mesh of part.meshes) expect(names).toContain(mesh);
    expect(files.reduce((sum, f) => sum + f.size, 0)).toBeLessThan(3 * 1024 * 1024);
  });
});
