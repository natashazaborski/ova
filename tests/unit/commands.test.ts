import { describe, expect, it } from "vitest";
import { matchParts, parseCommand, resolveCommand, type SceneInfo, type Situation } from "@/lib/ask/commands";
import { checkCare } from "@/lib/ask/care";
import { EXPLAINERS } from "@/lib/explainer/registry";
import { findPart, presetPose, SCENES } from "@/lib/viewer/manifest";
import { VISUALS } from "@/lib/visual/registry";
import { restingState, visualReducer } from "@/lib/visual/state";
import { orderState, sceneOf } from "@/components/ask/figure-scene";
import type { VisualState } from "@/lib/visual/state";

const at = (scene: SceneInfo | null, part: Partial<Situation> = {}): Situation => ({ scene, answered: true, canUndo: false, canLeave: false, back: "Back to reading", calm: false, canRead: true, ...part });
const say = (text: string, now: Situation) => {
  const spoken = parseCommand(text);
  return spoken && resolveCommand(spoken, now);
};
const iud = (change: Partial<VisualState> = {}, id: "copper-iud" | "hormonal-iud" = "copper-iud"): VisualState => ({ ...restingState(id), mode: "3d", ...change });
const motion = (index = 1): SceneInfo => ({ figure: "guide:patch", kind: "motion", view: "motion", part: null, parts: [], step: { name: "Middle", index, count: 3 }, can3d: false, solidParts: [] });

describe("reading commands", () => {
  it.each([
    ["Pause.", "pause"], ["Stop.", "pause"], ["please stop the animation", "pause"], ["Play that again.", "replay"], ["Go back one step.", "previous"], ["next step", "next"], ["What happens next?", "next"],
    ["Zoom in on that.", "focus"], ["OK Ova, zoom in on that please", "focus"], ["Can you move in closer?", "focus"], ["zoom out", "whole"], ["Turn it around.", "turn"], ["Reset the view.", "reset"], ["Explain that more simply.", "simpler"],
    ["say it in plain English", "simpler"], ["Show me the science.", "science"], ["Undo.", "undo"], ["Go back.", "back"], ["Back to the comparison", "return"], ["Show it in 3D", "solid"], ["read it aloud", "read"],
  ])("%s", (text, id) => expect(parseCommand(text)?.id).toBe(id));

  it.each(["How do I stop taking it?", "What about the ring?", "Does it stop ovulation?", "How do I go back to normal cycles?", "When does the pain stop?", "Is it safe to pause the pill?", "Play a role in fertility?", "Why does bleeding stop?"])("leaves questions alone: %s", (text) => expect(parseCommand(text)).toBeNull());
  it("keeps the named part", () => expect(parseCommand("Zoom in on the copper wire")).toEqual({ id: "focus", part: "the copper wire" }));
  it("never hides a care question", () => expect(checkCare("Stop, I have chest pain")).toBe("urgent"));
});

describe("meaning depends on the picture", () => {
  it("names the wire, and asks when there is nothing to point at", () => {
    const chosen = say("Zoom in on that", at(sceneOf("f", iud({ targetId: "coil" }), true)));
    expect(chosen).toMatchObject({ state: "confirm", act: { label: "Focus copper wire", order: { do: "focus", targetId: "coil" } } });
    const none = say("Zoom in on that", at(sceneOf("f", iud(), true)));
    expect(none?.state).toBe("choose");
    expect(say("Zoom in on the tube", at(sceneOf("anatomy", { ...restingState("anatomy"), mode: "3d" }, true)))).toMatchObject({ state: "choose", options: [{ label: "Focus left fallopian tube" }, { label: "Focus right fallopian tube" }] });
  });

  it("never offers a part the model lacks", () => {
    const reply = say("Zoom in on the copper wire", at(sceneOf("f", iud({}, "hormonal-iud"), true)));
    expect(reply).toMatchObject({ state: "choose", message: expect.stringMatching(/no part called/) });
    if (reply?.state === "choose") expect(reply.options.map((o) => o.label).join()).not.toMatch(/copper/i);
  });

  it("offers 3D from a flat IUD drawing, and says no elsewhere", () => {
    expect(say("Zoom in on that", at(sceneOf("f", { ...iud({ targetId: "coil" }), mode: "2d" }, true)))).toMatchObject({ state: "confirm", act: { label: "Show copper wire in 3D" } });
    expect(say("Zoom in on that", at(motion()))).toMatchObject({ state: "cannot" });
    expect(say("Turn it around", at(sceneOf("f", restingState("patch"), false)))).toMatchObject({ state: "cannot" });
    expect(say("Zoom in", at(null))).toMatchObject({ state: "cannot" });
  });

  it("confirms anything that moves, and only that", () => {
    const solid = at(sceneOf("f", iud({ targetId: "coil" }), true), { canUndo: true });
    for (const text of ["zoom in on that", "turn it around", "reset the view", "show me the 2D drawing"]) expect(say(text, solid)?.state, text).toBe("confirm");
    expect(say("play that again", at(motion()))).toMatchObject({ state: "confirm", act: { label: "Play “Middle”" } });
    for (const text of ["pause", "undo", "show me the science"]) expect(say(text, solid)?.state, text).toBe("run");
    expect(say("go back one step", at(motion()))).toMatchObject({ state: "run", act: { order: { do: "step", by: -1 } } });
    expect(say("show me the threads", solid)).toMatchObject({ state: "run", act: { order: { do: "select", targetId: "threads" } } });
  });

  it("leaves questions about the general model to the library", () => {
    const scene = sceneOf("anatomy", restingState("anatomy"), true);
    expect(say("Where is the cervix?", at(scene))).toBeNull();
    expect(say("Show me the lining", at(sceneOf("f", iud(), true)))).toBeNull();
  });

  it("stops at the first and last step, and respects still pictures", () => {
    expect(say("previous step", at(motion(0)))).toMatchObject({ state: "cannot", message: expect.stringMatching(/first step/) });
    expect(say("next step", at(motion(2)))).toMatchObject({ state: "cannot", message: expect.stringMatching(/last step/) });
    expect(say("play that again", at(motion(), { calm: true }))).toMatchObject({ state: "cannot" });
  });

  it("asks what “go back” means when it could be two things", () => {
    expect(say("Go back", at(motion(), { canUndo: true, canLeave: true }))).toMatchObject({ state: "choose", options: [{ id: "undo" }, { id: "return" }, { id: "back" }] });
    expect(say("Go back", at(motion()))).toMatchObject({ state: "run", act: { id: "return" } });
  });

  it("changes its key when the target or picture changes", () => {
    const key = (s: VisualState) => { const r = say("zoom in on that", at(sceneOf("f", s, true))); return r?.state === "confirm" ? r.act.key : null; };
    expect(key(iud({ targetId: "coil" }))).not.toBe(key(iud({ targetId: "stem" })));
  });
});

describe("every target exists", () => {
  it.each(Object.keys(SCENES) as (keyof typeof SCENES)[])("%s in 3D", (subject) => {
    for (const view of Object.keys(SCENES[subject].poses) as VisualState["view"][]) {
      const scene = sceneOf("f", { ...restingState(subject), mode: "3d", view }, true);
      expect(scene.parts.length).toBeGreaterThan(2);
      for (const part of scene.parts) {
        expect(findPart(subject, part.id), part.id).not.toBeNull();
        expect(matchParts(part.name, scene.parts).map((p) => p.id), part.name).toContain(part.id);
        let state: VisualState = { ...restingState(subject), mode: "3d", view };
        orderState((a) => void (state = visualReducer(state, a)), { do: "focus", targetId: part.id });
        expect(state).toMatchObject({ targetId: part.id, missing: false, camera: { to: "part" } });
        expect(findPart(subject, part.id)!.views).toContain(state.view);
      }
      for (const to of ["front", "angled", "back"] as const) {
        const pose = presetPose(subject, view, to)!;
        expect(Math.hypot(...pose.position.map((v, i) => v - pose.target[i]))).toBeLessThanOrEqual(44);
      }
    }
  });
  it("flat drawings list only parts they draw", () => {
    for (const id of Object.keys(VISUALS) as (keyof typeof VISUALS)[]) for (const p of sceneOf("f", restingState(id), false).parts) expect(p.told || id === "anatomy").toBe(true);
  });
  it("each step of every animation can be stepped through", () => {
    for (const e of EXPLAINERS) e.steps.forEach((s, index) => {
      const scene: SceneInfo = { ...motion(index), step: { name: s.id, index, count: e.steps.length } };
      expect(say("next step", at(scene))?.state).toBe(index === e.steps.length - 1 ? "cannot" : "run");
      expect(say("play that again", at(scene))?.state).toBe("confirm");
    });
  });
});

it("undo puts the angle back without jumping to a preset", () => {
  const before = iud({ targetId: "stem", camera: { to: "part", count: 4 } });
  const moved = visualReducer(before, { type: "focus", targetId: "coil", camera: true });
  const pose = { position: [1, 2, 3] as [number, number, number], target: [0, 0, 0] as [number, number, number] };
  expect(visualReducer(moved, { type: "restore", state: before, pose })).toMatchObject({ targetId: "stem", camera: { to: "pose", pose, count: 6 } });
  expect(visualReducer(moved, { type: "restore", state: before })).toMatchObject({ camera: { to: "stay", count: 6 } });
});
