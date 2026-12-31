import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { METHOD_IDS } from "@/lib/content/ids";
import { parseLibrary } from "@/lib/content/schema";
import { runExplainerAction } from "@/lib/explainer/actions";
import { AXIS, BLOOD, LH_ROUTE } from "@/components/explainer/kit";
import { pairStory } from "@/lib/content/pairs";
import { plainBlockers, plainSchema } from "@/lib/content/plain";
import { resolveAll } from "@/lib/explainer/captions";
import { readCues, trackFor, tracksSchema } from "@/lib/explainer/tracks";
import { ExplainerClock, runningClock } from "@/lib/explainer/clock";
import { camera, route, tweenPath } from "@/lib/explainer/motion";
import { EXPLAINERS, explainersFor } from "@/lib/explainer/registry";
import { narrate } from "@/lib/explainer/narration";
import { DISSOLVE, fitToWords, matchingStep, REST, sceneTime, stepAt } from "@/lib/explainer/steps";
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
    expect(variants("emergency")).toEqual(["Plan B type pill", "Ulipristal", "Copper IUD"]);
    expect(variants("permanent")).toEqual(["Tubes blocked", "Tubes removed"]);
    expect(explainersFor("cycle")[0].steps.map((s) => s.id)).toEqual(["period", "ready", "ovulation", "waiting"]);
    expect(EXPLAINERS).toHaveLength(22);
    // Depth is offered only where the drawing has something more to show.
    expect(EXPLAINERS.filter((e) => e.level === "science").map((e) => e.methodId).sort()).toEqual(["combined-pill", "implant", "patch", "ring", "shot"]);
  });

  it("uses unique IDs and scenes, and steps that follow on", () => {
    expect(new Set(EXPLAINERS.map((e) => e.id)).size).toBe(EXPLAINERS.length);
    expect(new Set(EXPLAINERS.map((e) => e.sceneId)).size).toBe(EXPLAINERS.length);
    for (const e of EXPLAINERS) {
      let end = 0;
      for (const s of e.steps) {
        expect(s.from, `${e.id}/${s.id}`).toBe(end);
        expect(s.still).toBeGreaterThan(s.from);
        expect(s.still).toBeLessThan(s.to);
        end = s.to;
      }
      expect(e.review).toBe("draft");
    }
  });

  it("covers all three ideas in every simple version, so an answer can always find its picture", () => {
    for (const e of EXPLAINERS.filter((x) => x.methodId !== "cycle" && x.level === "simple")) for (const anchor of ["delivery", "act", "effect"] as const) expect(matchingStep(e, anchor).anchor, `${e.id}/${anchor}`).toBe(anchor);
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
    // Told once unless someone asks for it to repeat.
    expect(clock.loop).toBe(false);
    clock.setLoop(true);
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
    expect(act({ type: "step", to: "outcome" })).toBe(true);
    expect(act({ type: "step", to: "next" })).toBe(false);
    expect(act({ type: "step", to: "warp" })).toBe(false);
    expect(act({ type: "seek", time: Number.NaN })).toBe(false);
    act({ type: "seek", time: 999 });
    expect(clock.time).toBe(patch.duration);
    expect(stepAt(patch.steps, patch.duration + 0.3)).toBe(3);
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

describe("the picture is fitted to the words", () => {
  const steps = EXPLAINERS.find((e) => e.id === "patch")!.steps;
  it("gives longer lines more time, and never too little to read", () => {
    const timed = fitToWords(steps, ["Two words.", "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen", "Short.", "Short."], null);
    expect(timed[0].end).toBe(5);
    expect(timed[1].end - timed[1].start).toBeCloseTo(15 / 2.5 + 1.3);
    for (const [i, s] of timed.entries()) {
      expect(s.start).toBe(i ? timed[i - 1].end : 0);
      expect(s.still).toBeGreaterThan(s.start);
      expect(s.still).toBeLessThan(s.end);
      // The drawing is on the right moment at each end of the line.
      expect(sceneTime(timed, s.start)).toBeCloseTo(s.from);
      expect(sceneTime(timed, s.end - 1e-6)).toBeCloseTo(s.to, 3);
    }
  });
  it("uses a recording's own cues when there is one", () => {
    const cues = [{ step: "skin", start: 0.2, end: 6 }, { step: "messenger", start: 6.3, end: 11 }, { step: "ovary", start: 11.4, end: 18 }, { step: "outcome", start: 18.2, end: 25 }];
    const ids = steps.map((s) => s.id);
    expect(fitToWords(steps, ["", "", "", ""], readCues(cues, ids)).map((s) => s.end)).toEqual([6, 11, 18, 25]);
    expect(readCues(cues.slice(1), ids)).toBeNull();
    expect(readCues([cues[1], cues[0], cues[2], cues[3]], ids)).toBeNull();
    expect(readCues([{ ...cues[0], end: 9 }, ...cues.slice(1)], ids)).toBeNull();
  });
});

describe("paths meet real shapes", () => {
  it("ends the vessel and the LH signal at the ovary, and starts LH at the gland", () => {
    const { gland, ovary } = AXIS;
    const start = LH_ROUTE.at(0), inside = ((start.x - gland.x) / gland.rx) ** 2 + ((start.y - gland.y) / gland.ry) ** 2;
    expect(inside).toBeLessThanOrEqual(1);
    for (const path of [BLOOD, LH_ROUTE]) {
      const end = path.at(1);
      // Just inside the ovary's edge, on its own side.
      expect(Math.abs(end.x - ovary.x) / (152 * ovary.s)).toBeLessThan(1);
      expect(Math.abs(end.x - ovary.x) / (152 * ovary.s)).toBeGreaterThan(0.7);
      expect(Math.abs(end.y - ovary.y)).toBeLessThan(40);
    }
    // The vessel passes directly under the gland.
    const closest = Math.min(...Array.from({ length: 200 }, (_, i) => BLOOD.at(i / 199)).map((p) => Math.hypot(p.x - gland.x, p.y - (gland.y + gland.ry))));
    expect(closest).toBeLessThan(24);
    // After the gland, LH stays inside the vessel all the way.
    const vessel = Array.from({ length: 400 }, (_, i) => BLOOD.at(i / 399));
    for (let u = 0.12; u <= 1; u += 0.04) {
      const p = LH_ROUTE.at(u);
      expect(Math.min(...vessel.map((v) => Math.hypot(v.x - p.x, v.y - p.y))), `at ${u}`).toBeLessThan(12);
    }
  });
});

const LIBRARY = "content/drafts/Ova-Content-Draft.json", PLAIN = "content/drafts/Ova-Plain-English.v1.json", COMPANION = "content/drafts/Ova-Plain-English-Draft.json";
const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));
describe.skipIf(!existsSync(LIBRARY) || !existsSync(PLAIN))("the plain-English layer", () => {
  const plain = existsSync(PLAIN) ? plainSchema.parse(read(PLAIN)) : null!, library = existsSync(LIBRARY) ? parseLibrary(read(LIBRARY)) : null!;
  it("backs every spoken line with a sentence in the guides", () => {
    const all = resolveAll(plain.captions, library);
    expect(all).toHaveLength(EXPLAINERS.length);
    expect(Object.keys(plain.captions.entries).sort()).toEqual(EXPLAINERS.map((e) => e.id).sort());
    for (const e of all) {
      expect(e.description.length).toBeGreaterThan(60);
      expect(e.references.length, e.id).toBeGreaterThan(0);
      for (const s of e.text) expect(s.passages.length, `${e.id}/${s.id}`).toBeGreaterThan(0);
      const [min, max] = e.level === "science" ? [30, 50] : [20, 36];
      expect(e.duration, e.id).toBeGreaterThanOrEqual(min);
      expect(e.duration, e.id).toBeLessThanOrEqual(max);
      expect(e.track).toBeNull();
    }
  });
  it("stays a draft, and cannot be released", () => {
    expect([plain.status, plain.publishable, plain.reviewedBy, plain.captions.reviewedBy]).toEqual(["draft", false, null, null]);
    expect(plainBlockers(plain).length).toBe(3);
  });
  it("uses the supplied copy word for word", () => {
    const { guides, narration } = read(COMPANION);
    for (const id of METHOD_IDS) expect([plain.guides[id].title, plain.guides[id].summary, plain.guides[id].like, plain.guides[id].tricky, plain.guides[id].how]).toEqual([guides[id].title, guides[id].summary, guides[id].whatYouMightLike, guides[id].whatCanBeTricky, guides[id].howItWorks]);
    for (const key of ["combined-pill|copper-iud", "patch|ring"]) expect(plain.compare.scripts[key].beats.map((b) => b.say)).toEqual(narration[key].map((b: string[]) => b[1]));
  });
  it("keeps the liver out of the benefits, and every STI line in", () => {
    for (const id of METHOD_IDS) {
      const g = plain.guides[id];
      expect(`${g.like} ${g.use.join(" ")}`, id).not.toMatch(/liver|first pass/i);
      if (id !== "condoms") expect(g.use.join(" "), id).toMatch(/doesn’t protect against STIs/);
    }
  });

  const pairs = METHOD_IDS.flatMap((a, i) => METHOD_IDS.slice(i + 1).map((b) => [a, b] as const));
  it("tells the same story whichever method is picked first", () => {
    for (const [a, b] of pairs) {
      const one = pairStory(plain, library, a, b), two = pairStory(plain, library, b, a);
      expect(one, `${a}+${b}`).toEqual(two);
      if (a === "emergency" || b === "emergency") {
        expect(one).toBeNull();
        continue;
      }
      expect(one!.film.duration, `${a}+${b}`).toBeGreaterThanOrEqual(30);
      expect(one!.film.duration, `${a}+${b}`).toBeLessThanOrEqual(60);
      expect(one!.film.text.at(-1)!.caption).toMatch(/\?$|want to talk about/);
      // Nobody wins, and nobody is told what to use.
      expect(JSON.stringify(one)).not.toMatch(/\b(better than|best for you|you should|we recommend|winner)\b/i);
    }
  });
  it("never says heavier periods belong to every IUD", () => {
    expect(plain.compare.fragments["hormonal-iud"]!.periods.say).not.toMatch(/heavier/);
    expect(plain.glossary.IUD.whatItDoes).not.toMatch(/heavier/);
    const pill = pairStory(plain, library, "combined-pill", "hormonal-iud")!;
    expect(pill.film.text.find((t) => t.id === "periods")!.caption).toMatch(/Both can make periods lighter/);
  });
  it("offers a lens only where both methods have a line for it", () => {
    for (const [a, b] of pairs) {
      const story = pairStory(plain, library, a, b);
      for (const r of story?.rows ?? []) if (r.beat) expect(story!.film.steps.some((s) => s.id === r.beat), `${a}+${b} ${r.criterion}`).toBe(true);
    }
    expect(pairStory(plain, library, "combined-pill", "patch")!.rows.find((r) => r.criterion === "procedure")!.beat).toBe("");
  });
});

describe("which recording may play", () => {
  const hash = "a".repeat(64), take = { file: "patch.af-heart.abc.wav", narrator: "Fixture", permission: "Fixture", voice: "af_heart", speed: 0.96, model: "m", language: "en", revision: "abc", duration: 9, sha256: hash, heardBy: null as string | null, heardAt: null as string | null, script: hash, cues: [{ step: "a", start: 0, end: 9 }] };
  const list = (more: object = {}) => tracksSchema.parse({ schemaVersion: 2, scriptVersion: "1", tracks: { patch: { ...take, ...more } } }), there = () => true;
  it("lets a reviewer hear one nobody has checked, and never the public", () => {
    expect(trackFor(list(), "patch", hash, there, false)).toMatchObject({ heard: false, computer: true });
    expect(trackFor(list(), "patch", hash, there, true)).toBeNull();
    expect(trackFor(list({ heardBy: "Fixture", heardAt: "2026-01-01" }), "patch", hash, there, true)).toMatchObject({ heard: true });
  });
  it("silences one whose words have changed, whose file is gone, or that was never made", () => {
    expect(trackFor(list(), "patch", "b".repeat(64), there, false)).toBeNull();
    expect(trackFor(list(), "patch", hash, () => false, false)).toBeNull();
    expect(trackFor(list(), "ring", hash, there, false)).toBeNull();
    expect(trackFor(null, "patch", hash, there, false)).toBeNull();
  });
});

describe("recorded sound", () => {
  /** A pretend recording that moves with the same hand-driven time. */
  function setup({ refuses = false } = {}) {
    const made = makeClock(20);
    let failed = 0;
    const voice = { currentTime: 0, playbackRate: 1, paused: true, ended: false, plays: 0,
      play() { this.plays += 1; if (refuses) return Promise.reject(new Error("no")); this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; } };
    const leave = narrate(made.clock, voice, () => void (failed += 1));
    const run = async (seconds: number) => {
      for (let i = 0; i < seconds * 10; i++) {
        await Promise.resolve();
        if (!voice.paused) voice.currentTime += 0.1 * voice.playbackRate;
        made.run(0.1);
      }
    };
    return { ...made, run, voice, leave, failures: () => failed };
  }
  it("leads the picture, so they stay together through pause, seek, speed and replay", async () => {
    const { clock, run, voice } = setup();
    const together = () => expect(Math.abs(clock.time - voice.currentTime)).toBeLessThan(0.15);
    clock.play();
    await run(3);
    together();
    clock.pause();
    expect(voice.paused).toBe(true);
    clock.seek(12);
    clock.play();
    await run(1);
    expect(clock.time).toBeGreaterThan(12.5);
    together();
    clock.setRate(1.25);
    await run(2);
    expect(voice.playbackRate).toBe(1.25);
    together();
    clock.replay();
    await run(1);
    expect(clock.time).toBeLessThan(2);
    together();
    clock.pause();
  });
  it("holds while the voice is not ready, tells it once, and lets go when turned off", async () => {
    const { clock, run, voice, leave } = setup();
    clock.play();
    await run(1);
    const at = clock.time;
    voice.paused = true;
    await run(2);
    expect(clock.time).toBeCloseTo(at, 1);
    voice.paused = false;
    voice.currentTime = 20;
    voice.ended = true;
    await run(0.3);
    expect([clock.playing, clock.time]).toEqual([false, 20]);
    leave();
    expect(clock.follow).toBeNull();
  });
  it("tells it again from the start, with its sound, when someone picks Repeat", async () => {
    const { clock, run, voice } = setup();
    clock.setLoop(true);
    clock.play();
    await run(1);
    voice.currentTime = 20;
    voice.ended = true;
    await run(1.5);
    // The usual rest and fade come first, in silence.
    expect(clock.time).toBeGreaterThan(20);
    voice.ended = false;
    voice.currentTime = 0;
    await run(2.2);
    expect(clock.playing).toBe(true);
    expect(clock.time).toBeLessThan(2);
    expect(voice.currentTime).toBeLessThan(2);
    clock.pause();
  });
  it("carries on in silence when a recording will not play, and says so", async () => {
    const { clock, run, failures } = setup({ refuses: true });
    clock.play();
    await run(2);
    expect(failures()).toBe(1);
    expect(clock.time).toBeGreaterThan(1);
    clock.pause();
  });
  it("never uses the device's own voice", () => {
    for (const file of ["src/lib/explainer/narration.ts", "src/components/explainer/use-narration.ts", "src/components/explainer/explainer-figure.tsx"]) expect(readFileSync(file, "utf8"), file).not.toMatch(/speechSynthesis|\.read\(/);
  });
});
