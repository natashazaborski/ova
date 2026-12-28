import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildComparison, getAnnualMeasures } from "@/lib/content/comparison";
import { METHOD_IDS } from "@/lib/content/ids";
import { resolvePair } from "@/lib/content/pair";
import { parseLibrary, releaseBlockers, SHARED_PARAGRAPHS } from "@/lib/content/schema";
import { buildSearchIndex, searchEntries } from "@/lib/content/search";
import { getCatalogue, getMethod, getSharedGuidance, getStiNotes, getTerm, getTermsUsedBy } from "@/lib/content/selectors";
import { parseBlocks, parseInline, splitConditions, splitFrequency } from "@/lib/content/text";
import { makeLibrary } from "./fixture";

const DRAFT = "content/drafts/Ova-Content-Draft.json";

describe("validation", () => {
  it("accepts a complete library", () => {
    expect(parseLibrary(makeLibrary()).methods).toHaveLength(11);
  });

  it.each<[string, (l: ReturnType<typeof makeLibrary>) => void, RegExp]>([
    ["a missing guide", (l) => void l.methods.pop(), /missing the "permanent" guide/],
    ["a repeated ID", (l) => void (l.methods[1].id = "combined-pill"), /2 guides with the ID "combined-pill"/],
    ["an unknown ID", (l) => void (l.methods[1].id = "sponge"), /method "sponge" › id/],
    ["an empty section", (l) => void (l.methods[7].simple.sections.Cons = " "), /method "copper-iud" › simple › sections › Cons: is empty/],
    ["a repeated term", (l) => void (l.glossary[1].term = "Term 0"), /repeated term/],
    ["a missing hash", (l) => void delete l.sourceHashes["patch-deep.md"], /"patch-deep.md" has no entry/],
    ["display text that drifted", (l) => void (l.methods[0].displayDraft.pros = ["- Better"]), /does not match the "Pros" section/],
    ["missing emergency text", (l) => void (l.sharedGuidance.intro = l.sharedGuidance.intro.replace("GET", "get")), /GET EMERGENCY CARE/],
  ])("explains %s", (_name, breakIt, message) => {
    const library = makeLibrary();
    breakIt(library);
    expect(() => parseLibrary(library)).toThrow(message);
  });

  it("blocks release until every method and the library are approved", () => {
    const library = makeLibrary();
    expect(releaseBlockers(parseLibrary(library)).length).toBeGreaterThan(30);
    library.publishable = true;
    library.status = "approved";
    library.clinicalReview = { by: "Fixture" };
    for (const m of library.methods) Object.assign(m, { status: "approved", reviewedBy: "Fixture", reviewedAt: "2026-01-01" });
    expect(releaseBlockers(parseLibrary(library))).toEqual([]);
    library.methods[3].reviewedBy = null;
    expect(releaseBlockers(parseLibrary(library))).toEqual(['method "mini-pill": reviewedBy is empty']);
  });
});

describe("draft gate", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("never loads a draft outside development", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.resetModules();
    const { getLibrary } = await import("@/lib/content/library");
    expect(getLibrary()?.stage).not.toBe("draft");
  });
});

describe("comparison rules", () => {
  const library = parseLibrary(makeLibrary());
  const rowIds = (a: "emergency" | "permanent" | "condoms", b: "patch") => buildComparison(library, a, b)!.rows.map((r) => r.id);

  it("resolves pairs and explains bad values", () => {
    expect(resolvePair("patch", "ring")).toEqual({ a: "patch", b: "ring", problems: [] });
    expect(resolvePair("patch", "patch")).toEqual({ a: "patch", b: null, problems: [{ kind: "duplicate", id: "patch" }] });
    expect(resolvePair("nope", "ring")).toEqual({ a: null, b: "ring", problems: [{ kind: "unknown", value: "nope" }] });
    expect(resolvePair(undefined, "").problems).toEqual([]);
    expect(buildComparison(library, "patch", "patch")).toBeNull();
  });

  it("keeps ranges, bounds and variants as written", () => {
    const measures = (id: string) => getAnnualMeasures(getMethod(library, id)!);
    expect(measures("hormonal-iud")).toEqual([{ label: null, value: "4 to 5" }]);
    expect(measures("permanent")).toEqual([{ label: null, value: "Under 3" }]);
    expect(measures("condoms")).toEqual([
      { label: "External", value: "1" },
      { label: "Internal", value: "2" },
    ]);
    expect(measures("emergency")).toBeNull();
  });

  it("drops yearly figures when emergency contraception is involved", () => {
    expect(rowIds("emergency", "patch")).not.toContain("typical-use");
    expect(buildComparison(library, "patch", "emergency")!.eventOnly?.id).toBe("emergency");
  });

  it("keeps multi-year figures in their own row", () => {
    const { rows } = buildComparison(library, "permanent", "patch")!;
    const longTerm = rows.find((r) => r.id === "long-term")!;
    expect(longTerm.a).toEqual({ kind: "text", markdown: "- 1 in 9 over 10 years." });
    expect(longTerm.b).toEqual({ kind: "missing" });
    expect(rowIds("condoms", "patch")).not.toContain("long-term");
  });

  it("shows shared paragraphs once", () => {
    const how = buildComparison(library, "patch", "ring")!.rows.find((r) => r.id === "how")!;
    expect(how.shared).toBe("Same opening.");
    expect(how.a).toEqual({ kind: "text", markdown: "Only patch." });
  });
});

describe("text", () => {
  it("reads paragraphs, lists and bold, and leaves HTML as text", () => {
    expect(parseBlocks("One\n\n- a\n- b\n1. c")).toEqual([
      { type: "paragraph", text: "One" },
      { type: "list", ordered: false, items: ["a", "b"] },
      { type: "list", ordered: true, items: ["c"] },
    ]);
    expect(parseInline("**x** <b>y</b>")).toEqual([
      { text: "x", bold: true },
      { text: " <b>y</b>", bold: false },
    ]);
  });
  it("separates frequency labels only when they lead", () => {
    expect(splitFrequency("COMMON to VERY COMMON: a, b")).toEqual({ label: "COMMON to VERY COMMON", text: "a, b" });
    expect(splitFrequency("Regret is COMMON: maybe").label).toBeNull();
  });
});

describe.skipIf(!existsSync(DRAFT))("the supplied draft", () => {
  const raw = existsSync(DRAFT) ? JSON.parse(readFileSync(DRAFT, "utf8")) : null;
  const library = raw && parseLibrary(raw, DRAFT);

  it("has every expected part", () => {
    expect(getCatalogue(library).map((m) => m.id)).toEqual([...METHOD_IDS]);
    expect(new Set(library.methods.flatMap((m: { simple: { file: string }; inDepth: { file: string } }) => [m.simple.file, m.inDepth.file])).size).toBe(22);
    expect(library.glossary).toHaveLength(27);
    expect(Object.keys(library.sourceHashes)).toHaveLength(26);
    expect(getTerm(library, "OVULATION")?.scientific).toBeTruthy();
  });

  it("cannot be released", () => expect(releaseBlockers(library)).not.toEqual([]));

  it("keeps the exact figures", () => {
    const values = (id: string) => getAnnualMeasures(getMethod(library, id)!)?.map((m) => [m.label, m.value]);
    expect(values("hormonal-iud")).toEqual([[null, "0.1 to 0.4"]]);
    expect(values("permanent")).toEqual([[null, "Under 1"]]);
    expect(values("condoms")).toEqual([["External", "13"], ["Internal", "21"]]);
  });

  it("loses no words when sentences are laid out as lists", () => {
    let split = 0;
    for (const m of library.methods) {
      for (const block of parseBlocks(m.simple.sections["Who should check first"])) {
        if (block.type !== "paragraph") continue;
        const parts = splitConditions(block.text);
        if (!parts) continue;
        split += 1;
        expect([parts.lead, ...parts.items, parts.rest].filter(Boolean).join(" ")).toBe(block.text);
      }
      for (const item of m.simple.sections["Good to know (warnings)"].split("\n")) {
        const { label, text } = splitFrequency(item.slice(2));
        expect(label ? `- ${label}: ${text}` : `- ${text}`).toBe(item);
      }
    }
    expect(split).toBeGreaterThan(5);
  });

  it("finds STI notes, shared text and glossary terms for each method", () => {
    for (const m of library.methods) {
      expect(getStiNotes(m).length, m.id).toBeGreaterThan(0);
      expect(getTermsUsedBy(library, m).length, m.id).toBeGreaterThan(0);
    }
    for (const key of Object.keys(SHARED_PARAGRAPHS)) expect(getSharedGuidance(library, key as keyof typeof SHARED_PARAGRAPHS)).not.toBe("");
  });

  it("answers everyday searches", () => {
    const first = (q: string) => searchEntries(buildSearchIndex(library), q)[0]?.title;
    expect(first("copper")).toBe("Copper IUD");
    expect(first("what is ovulation?")).toBe("ovulation");
    expect(first("plan b")).toBe("Emergency contraception");
    expect(first("cycle")).toBe("Your cycle, simply");
    expect(first("zzzz")).toBeUndefined();
  });
});
