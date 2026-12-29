import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { METHOD_IDS } from "@/lib/content/ids";
import { parseLibrary } from "@/lib/content/schema";
import { runExplainerAction } from "@/lib/explainer/actions";
import { captionsSchema, resolveAll } from "@/lib/explainer/captions";
import { ExplainerClock, runningClock } from "@/lib/explainer/clock";
import { camera, route, tweenPath } from "@/lib/explainer/motion";
import { EXPLAINERS, explainersFor } from "@/lib/explainer/registry";
import { narrate } from "@/lib/explainer/narration";
import { ANCHORS, DISSOLVE, matchingStep, REST, stepAt } from "@/lib/explainer/steps";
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
    // The last picture rests first, so its words can be read.
    expect(ExplainerClock.fade(clock.time, 10)).toEqual({ end: 1, start: 0 });
    run(REST + DISSOLVE);
    expect(clock.time).toBeLessThan(1);
    clock.setLoop(false);
    run(12);
    expect([clock.playing, clock.time]).toEqual([false, 10]);
    clock.play();
    expect(clock.time).toBe(0);
    clock.pause();
  });

  it("never shows the end and the start together", () => {
    const at = (t: number) => ExplainerClock.fade(10 + REST + t, 10);
    expect(at(DISSOLVE * 0.25).end).toBeCloseTo(0.5);
    expect(at(DISSOLVE * 0.75).start).toBeCloseTo(0.5);
    for (let t = 0; t <= DISSOLVE; t += 0.05) expect(Math.min(at(t).end, at(t).start)).toBe(0);
    // The words change with the picture, not before it.
    const { steps, duration } = EXPLAINERS[0];
    expect(stepAt(steps, duration + REST + DISSOLVE * 0.4)).toBe(steps.length - 1);
    expect(stepAt(steps, duration + REST + DISSOLVE * 0.6)).toBe(0);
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

describe("sound", () => {
  const steps = [{ id: "a", anchor: null, start: 0, end: 3, still: 2 }, { id: "b", anchor: null, start: 3, end: 6, still: 5 }];
  const words = ["One short line.", "A much longer line that a voice needs quite a few seconds to finish saying out loud."];
  function setup() {
    const made = makeClock(6), said: string[] = [];
    let done: (() => void) | undefined, stops = 0;
    const voice = { read: (parts: string[], end?: () => void) => (said.push(...parts), void (done = end)), stop: () => void (stops += 1) };
    const leave = narrate(made.clock, steps, words, voice);
    return { ...made, said, leave, finish: () => done?.(), stops: () => stops };
  }

  it("says each caption word for word, and waits for the voice", () => {
    const { clock, run, said, finish } = setup();
    expect(said).toEqual([]);
    clock.play();
    expect(said).toEqual([words[0]]);
    run(12);
    expect(clock.time).toBeCloseTo(2.99);
    expect(clock.playing).toBe(true);
    finish();
    run(0.2);
    expect(said).toEqual(words);
    // A long line slows the picture instead of leaving it behind.
    expect(clock.rate).toBeLessThan(0.8);
    run(20);
    expect(clock.time).toBeCloseTo(5.99);
  });

  it("tells the story once, even when looping is on", () => {
    const { clock, run, finish } = setup();
    clock.play();
    for (const seconds of [4, 1, 12]) {
      run(seconds);
      finish();
    }
    run(5);
    expect([clock.playing, clock.time, clock.loop]).toEqual([false, 6, true]);
  });

  it("goes quiet on pause, starts the line again on play, and lets go when turned off", () => {
    const { clock, run, said, stops, leave } = setup();
    clock.play();
    run(1);
    clock.pause();
    expect(stops()).toBe(1);
    clock.play();
    expect(said).toEqual([words[0], words[0]]);
    clock.seek(4);
    expect(said.at(-1)).toBe(words[1]);
    leave();
    expect([clock.once, clock.rate, clock.waitAt]).toEqual([false, 1, null]);
    clock.pause();
  });
});
