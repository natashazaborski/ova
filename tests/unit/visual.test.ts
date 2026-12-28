import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { METHOD_IDS } from "@/lib/content/ids";
import { listSentences, resolveTargets } from "@/lib/content/passages";
import { parseLibrary, type Library } from "@/lib/content/schema";
import { markTerms } from "@/lib/content/text";
import { VISUALS } from "@/lib/visual/registry";
import { initialComparison, restingState, visualReducer } from "@/lib/visual/state";

const DRAFT = "content/drafts/Ova-Content-Draft.json";

describe("visual state", () => {
  it("focuses a part, its view and its section together", () => {
    const s = visualReducer(restingState("hormonal-iud"), { type: "focus", targetId: "lining" });
    expect(s).toMatchObject({ methodId: "hormonal-iud", sceneId: "uterus-hormonal", view: "body", targetId: "lining", sectionId: "cycle", topic: "cycle", missing: false });
    expect(visualReducer(s, { type: "reset" })).toEqual(restingState("hormonal-iud"));
  });

  it("keeps the topic when the method changes", () => {
    const device = initialComparison("copper-iud", "hormonal-iud", undefined, undefined);
    expect([device.targetId, device.topic]).toEqual(["coil", "device"]);
    const other = visualReducer(device, { type: "method", methodId: "hormonal-iud" });
    expect([other.targetId, other.topic, other.view]).toEqual(["reservoir", "device", "object"]);
    const cycle = visualReducer(other, { type: "topic", topic: "cycle" });
    expect(visualReducer(cycle, { type: "method", methodId: "copper-iud" })).toMatchObject({ targetId: "lining", topic: "cycle", view: "body" });
  });

  it("keeps the same part when it has no topic", () => {
    const s = visualReducer(restingState("copper-iud"), { type: "focus", targetId: "ovary" });
    expect(visualReducer(s, { type: "method", methodId: "hormonal-iud" }).targetId).toBe("ovary");
  });

  it("falls back to the still picture for anything it cannot draw", () => {
    const unknown = visualReducer(restingState("copper-iud"), { type: "focus", targetId: "warp-core" });
    expect(unknown).toMatchObject({ missing: true, targetId: null, view: "object" });
    expect(initialComparison("condoms", "patch", "cycle", "condoms")).toMatchObject({ missing: true, topic: "cycle", view: "object" });
  });

  it("restores a comparison from its URL and ignores junk", () => {
    expect(initialComparison("copper-iud", "hormonal-iud", "cycle", "hormonal-iud")).toMatchObject({ methodId: "hormonal-iud", targetId: "lining" });
    expect(initialComparison("copper-iud", "hormonal-iud", "x", "patch")).toMatchObject({ methodId: "copper-iud", topic: "device" });
  });
});

describe("inline terms", () => {
  it("marks each term once and keeps every character", () => {
    const used = new Set<string>();
    const text = "Blocks LH and ovulation; LH again, ovulation again.";
    const parts = markTerms(text, ["LH", "ovulation"], used);
    expect(parts.map((p) => p.text).join("")).toBe(text);
    expect(parts.filter((p) => p.term).map((p) => p.term)).toEqual(["LH", "ovulation"]);
    expect(markTerms("LH", ["LH"], used)).toEqual([{ text: "LH" }]);
  });
});

describe.skipIf(!existsSync(DRAFT))("visuals and the supplied draft", () => {
  const library = (existsSync(DRAFT) ? parseLibrary(JSON.parse(readFileSync(DRAFT, "utf8"))) : null) as Library;

  it.each([...METHOD_IDS])("%s: every part quotes a real sentence", (id) => {
    const method = library.methods.find((m) => m.id === id)!;
    expect(VISUALS[id].sceneId).toBe(method.proposedScene);
    for (const t of resolveTargets(method)) {
      expect(t.passage, `${id}/${t.id}`).toBeTruthy();
      expect(method.inDepth.sections[t.source as "How it works"]).toContain(t.passage);
    }
  });

  it("draws a thin lining only where the guide says so", () => {
    for (const m of library.methods) {
      const says = /thins the (uterine )?lining/.test(m.inDepth.sections["How it works"]);
      expect(Boolean(VISUALS[m.id].thinLining) , m.id).toBe(says || m.id === "hormonal-iud");
    }
  });

  it("splits sentences without losing words", () => {
    for (const m of library.methods)
      for (const text of Object.values(m.inDepth.sections)) expect(listSentences(text).join(" ").replace(/\s+/g, " ")).toBe(text.replace(/^- /gm, "").replace(/\s+/g, " "));
  });
});
