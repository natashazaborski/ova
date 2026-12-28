import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { METHOD_IDS } from "@/lib/content/ids";
import { parseLibrary } from "@/lib/content/schema";
import { runExplainerAction } from "@/lib/explainer/actions";
import { captionsSchema, resolveAll } from "@/lib/explainer/captions";
import { DISSOLVE, ExplainerClock, runningClock } from "@/lib/explainer/clock";
import { camera, route, tweenPath } from "@/lib/explainer/motion";
import { EXPLAINERS, explainersFor } from "@/lib/explainer/registry";
import { ANCHORS, matchingStep, stepAt } from "@/lib/explainer/steps";
import { findTarget } from "@/lib/visual/registry";
import { SCENES as MODELS } from "@/lib/viewer/manifest";

/** A clock whose frames and time are driven by hand. */
function makeClock(duration = 10) {
  let now = 0, id = 0;
  const waiting = new Map<number, () => void>();
  const clock = new ExplainerClock(duration, {
    now: () => now,
    request: (callback) => (waiting.set(++id, callback), id),
    cancel: (key) => void waiting.delete(key),
  });
  const run = (seconds: number, step = 0.1) => {
    for (let t = 0; t < seconds - 1e-9; t += step) {
      now += step;
      const due = [...waiting.values()];
      waiting.clear();
      due.forEach((callback) => callback());
    }
  };
  return { clock, run, waiting, skip: (s: number) => void (now += s) };
}

describe("coverage", () => {
  const variants = (id: (typeof METHOD_IDS)[number]) => explainersFor(id).map((e) => e.variant);
  it("has an animation for every method, each variant, and the cycle", () => {
    for (const id of METHOD_IDS) expect(explainersFor(id).length, id).toBeGreaterThan(0);
    expect(variants("mini-pill")).toEqual(["Norethindrone", "Drospirenone"]);
    expect(variants("condoms")).toEqual(["External", "Internal"]);
    expect(variants("emergency")).toEqual(["Levonorgestrel", "Ulipristal", "Copper IUD"]);
    expect(variants("permanent")).toEqual(["Tubes blocked", "Tubes removed"]);
    expect(explainersFor("cycle")[0].steps.map((s) => s.id)).toEqual(["period", "ready", "ovulation", "waiting"]);
    expect(EXPLAINERS).toHaveLength(17);
  });

  it("uses unique IDs and scenes, and sensible timings", () => {
    expect(new Set(EXPLAINERS.map((e) => e.id)).size).toBe(EXPLAINERS.length);
    expect(new Set(EXPLAINERS.map((e) => e.sceneId)).size).toBe(EXPLAINERS.length);
    for (const e of EXPLAINERS) {
      const [min, max] = e.methodId === "cycle" ? [20, 30] : [9, 18];
      expect(e.duration, e.id).toBeGreaterThanOrEqual(min);
      expect(e.duration, e.id).toBeLessThanOrEqual(max);
      let end = 0;
      for (const s of e.steps) {
        expect(s.start).toBe(end);
        expect(s.still).toBeGreaterThan(s.start);
        expect(s.still).toBeLessThan(s.end);
        // Long enough to read a caption.
        expect(s.end - s.start, `${e.id}/${s.id}`).toBeGreaterThanOrEqual(2.9);
        end = s.end;
      }
      expect(e.review).toBe("draft");
    }
  });

  it("covers all three ideas in every method, so any two can be compared", () => {
    for (const e of EXPLAINERS.filter((x) => x.methodId !== "cycle")) for (const [anchor] of ANCHORS) expect(matchingStep(e, anchor).anchor, `${e.id}/${anchor}`).toBe(anchor);
  });

  it("links to 3D for the two IUDs only, and only to real parts", () => {
    for (const e of EXPLAINERS) {
      const links = Object.entries(e.target3d);
      if (e.methodId !== "copper-iud" && e.methodId !== "hormonal-iud") {
        expect(links).toEqual([]);
        continue;
      }
      expect(links).toHaveLength(e.steps.length);
      for (const [step, target] of links) {
        expect(e.steps.some((s) => s.id === step)).toBe(true);
        expect(MODELS[e.methodId].parts[target!], `${e.id}/${target}`).toBeDefined();
      }
    }
    expect(findTarget("copper-iud", "coil")).not.toBeNull();
  });
});

describe("the clock", () => {
  it("follows elapsed time, loops through the dissolve, and stops when asked", () => {
    const { clock, run } = makeClock(10);
    clock.play();
    run(4);
    expect(clock.time).toBeCloseTo(4);
    run(6.4);
    expect(clock.time).toBeGreaterThan(10);
    expect(ExplainerClock.melt(clock.time, 10)).toBeGreaterThan(0);
    run(DISSOLVE);
    expect(clock.time).toBeLessThan(1);
    clock.setLoop(false);
    run(12);
    expect([clock.playing, clock.time]).toEqual([false, 10]);
    clock.play();
    expect(clock.time).toBe(0);
    clock.pause();
  });

  it("resumes where it was paused and never rests mid-dissolve", () => {
    const { clock, run, waiting } = makeClock(10);
    clock.play();
    run(3);
    clock.pause();
    expect(waiting.size).toBe(0);
    run(5);
    clock.play();
    run(1);
    expect(clock.time).toBeCloseTo(4);
    clock.time = 10.4;
    clock.pause();
    expect(clock.time).toBe(10);
  });

  it("moves one figure at a time", () => {
    const a = makeClock(), b = makeClock();
    a.clock.play();
    b.clock.play();
    expect([a.clock.playing, b.clock.playing, runningClock() === b.clock]).toEqual([false, true, true]);
    b.clock.pause();
    expect(runningClock()).toBeNull();
  });

  it("does not leap ahead after the page was busy", () => {
    const { clock, run, skip } = makeClock();
    clock.play();
    run(1);
    skip(30);
    run(0.1);
    expect(clock.time).toBeLessThan(1.5);
    clock.pause();
  });

  it("obeys typed actions and refuses ones that do not fit", () => {
    const { clock } = makeClock(EXPLAINERS[1].duration);
    const patch = EXPLAINERS[1], act = (a: Parameters<typeof runExplainerAction>[2]) => runExplainerAction(clock, patch, a);
    expect(act({ type: "step", to: "next" })).toBe(true);
    expect(clock.time).toBe(patch.steps[1].still);
    // Picking a step, then playing, plays that step from its start.
    clock.play();
    expect(clock.time).toBe(patch.steps[1].start);
    clock.pause();
    expect(act({ type: "step", to: "ovary" })).toBe(true);
    expect(act({ type: "step", to: "next" })).toBe(false);
    expect(act({ type: "step", to: "warp" })).toBe(false);
    expect(act({ type: "seek", time: Number.NaN })).toBe(false);
    act({ type: "seek", time: 999 });
    expect(clock.time).toBe(patch.duration);
    expect(stepAt(patch.steps, patch.duration + 0.3)).toBe(2);
  });
});

describe("motion helpers", () => {
  it("gives the same place for the same moment", () => {
    const keys = [{ t: 1, x: 0, y: 0, z: 1 }, { t: 3, x: 100, y: 50, z: 4 }];
    expect(camera(2.2, keys)).toEqual(camera(2.2, keys));
    expect(camera(0, keys)).toMatchObject({ x: 0, z: 1 });
    expect(camera(9, keys)).toMatchObject({ x: 100, z: 4 });
    const r = route([[0, 0], [100, 0]]);
    expect(r.at(0.5).x).toBeCloseTo(50, 0);
    expect(tweenPath("M0 0L10-10", "M10 0L20-20", 0.5).replace(/\s+/g, " ")).toBe("M 5 0L 15 -15");
  });
});

const LIBRARY = "content/drafts/Ova-Content-Draft.json", CAPTIONS = "content/drafts/Ova-Explainer-Captions.json";
describe.skipIf(!existsSync(LIBRARY) || !existsSync(CAPTIONS))("draft captions", () => {
  const read = (file: string) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null);
  it("every step has a short caption backed by a sentence in the guides", () => {
    const captions = captionsSchema.parse(read(CAPTIONS));
    const all = resolveAll(captions, parseLibrary(read(LIBRARY)));
    expect(all).toHaveLength(17);
    expect(all.find((e) => e.id === "cycle")!.steps.map((s) => s.name)).toEqual(["Period", "Getting an egg ready", "Ovulation", "Waiting"]);
    expect(Object.keys(captions.entries).sort()).toEqual(EXPLAINERS.map((e) => e.id).sort());
    for (const e of all) {
      expect(e.description.length).toBeGreaterThan(60);
      expect(e.references.length).toBeGreaterThan(0);
      for (const s of e.text) expect(s.passages.length, `${e.id}/${s.id}`).toBeGreaterThan(0);
    }
    expect([captions.status, captions.reviewedBy]).toEqual(["draft", null]);
  });
});
