import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildCorpus } from "@/lib/ask/corpus";
import { getLibrary } from "@/lib/content/library";
import { parseLibrary, withoutWithdrawn } from "@/lib/content/schema";
import { judge } from "@/lib/handoff/registry";
import { approvalOf, assignIds, basis, compareRuns, dependents, fromCsv, isQuiet, toCsv } from "../../scripts/review/engine.mjs";
import { makeApproved, writeRelease } from "./approved";

/** Made-up content with the shape the audit builds. Nothing here is medical. */
type Raw = { key: string; id?: string; scope?: string; kind: string; method: string; text: string; uses?: string[]; sources?: string[] };
const world = (): Raw[] =>
  ["copper-iud", "hormonal-iud", "patch"].flatMap((m): Raw[] => [
    { key: `${m}/a`, scope: `${m}.how`, kind: "claim", method: m, text: `The ${m} teapot pours slowly into one blue cup.`, sources: [m === "patch" ? "leaflet" : "manual"] },
    { key: `${m}/b`, scope: `${m}.how`, kind: "claim", method: m, text: `Its lid stays on while the ${m} teapot is warm.` },
    { key: `film.${m}`, id: `film.${m}.pour`, kind: "caption", method: m, text: `Watch the ${m} teapot pour.`, uses: [`${m}/a`] },
    { key: `drawing.${m}`, id: `drawing.${m}`, kind: "visual", method: m, text: `shape-${m}`, uses: [`film.${m}`] },
    { key: `mesh.${m}`, id: `mesh.${m}.spout`, kind: "visual", method: m, text: JSON.stringify({ label: "Spout" }), uses: [`${m}/a`] },
    { key: `beside.${m}`, id: `beside.${m}`, kind: "comparison", method: m, text: `The ${m} one pours.`, uses: [`${m}/a`] },
    { key: `ask.${m}`, id: `ask.${m}.1`, kind: "surface", method: m, text: "passage", uses: [`${m}/a`] },
    { key: `handout.${m}`, id: `handout.${m}`, kind: "surface", method: m, text: "handout", uses: [`${m}/a`, `${m}/b`] },
  ]).concat([
    { key: "pair", id: "pair.iuds", kind: "surface", method: "comparison", text: "pair", uses: ["beside.copper-iud", "beside.hormonal-iud"] },
    { key: "layout", id: "layout.page", kind: "layout", method: "all", text: "css-1" },
  ]);
const SOURCES = { manual: "v1", leaflet: "v1" };
const first = () => {
  const { items, ledger } = assignIds(world());
  return { items, ledger, baseline: { items, sources: SOURCES } };
};
const again = (edit: (raw: Raw[]) => Raw[] | void, ledger: object) => {
  const raw = world();
  return assignIds(edit(raw) ?? raw, ledger).items;
};

describe("the review record", () => {
  it("finds nothing when nothing changed, however the lines are ordered", () => {
    const { ledger, baseline } = first();
    expect(isQuiet(compareRuns(baseline, again(() => {}, ledger), SOURCES))).toBe(true);
    expect(isQuiet(compareRuns(baseline, again((r) => r.reverse(), ledger), SOURCES))).toBe(true);
    // Bold marks and spacing are layout.
    expect(isQuiet(compareRuns(baseline, again((r) => void (r[0].text = r[0].text.replace("teapot", "**teapot** ")), ledger), SOURCES))).toBe(true);
  });

  it("follows one changed IUD line into its comparison, film, answer and handout, and nothing else", () => {
    const { items, ledger, baseline } = first();
    const now = again((r) => void (r[0].text = "The copper-iud teapot pours quickly into one blue cup."), ledger);
    const d = compareRuns(baseline, now, SOURCES);
    expect(d.changed).toEqual([items[0].id]);
    expect(d.added).toEqual([]);
    expect(d.removed).toEqual([]);
    expect(d.downstream).toEqual(["ask.copper-iud.1", "beside.copper-iud", "drawing.copper-iud", "film.copper-iud.pour", "handout.copper-iud", "mesh.copper-iud.spout", "pair.iuds"]);
    expect(d.downstream.join()).not.toMatch(/patch|hormonal/);
  });

  it("keeps an ID through an edit, never reuses a retired one, and reports removals with what rested on them", () => {
    const { items, ledger, baseline } = first();
    const cut = assignIds(world().filter((r) => r.key !== "copper-iud/b"), ledger);
    const d = compareRuns(baseline, cut.items, SOURCES);
    expect(d.removed).toEqual([items[1].id]);
    expect(d.remapped).toEqual(["handout.copper-iud"]);
    const other = assignIds([...world().filter((r) => r.key !== "copper-iud/b"), { key: "new", scope: "copper-iud.how", kind: "claim", method: "copper-iud", text: "Entirely fresh sentence about saucers and spoons." }], cut.ledger);
    expect(other.items.at(-1)!.id).not.toBe(items[1].id);
  });

  it("reopens what rested on a removed or updated source, and only that", () => {
    const { items, baseline } = first();
    const gone = compareRuns(baseline, items, { leaflet: "v1" });
    expect(gone.movedSources).toEqual(["manual"]);
    expect(gone.sourced).toHaveLength(2);
    expect(gone.downstream.join()).not.toContain("patch");
    expect(compareRuns(baseline, items, { manual: "v1", leaflet: "v2" }).sourced.join()).toMatch(/^patch/);
  });

  it("notices a changed mesh label", () => {
    const { ledger, baseline } = first();
    const now = again((r) => void (r.find((x) => x.key === "mesh.copper-iud")!.text = JSON.stringify({ label: "Handle" })), ledger);
    expect(compareRuns(baseline, now, SOURCES)).toMatchObject({ changed: ["mesh.copper-iud.spout"], downstream: [], looks: [] });
  });

  it("asks for a look, not a medical review, when only layout changed", () => {
    const { ledger, baseline } = first();
    const d = compareRuns(baseline, again((r) => void (r.at(-1)!.text = "css-2"), ledger), SOURCES);
    expect(d.looks).toEqual(["layout.page"]);
    expect({ ...d, looks: [] }).toMatchObject({ changed: [], added: [], removed: [], downstream: [], sourced: [] });
  });

  it("gives approval only for a named person's full record, and only while nothing under it moves", () => {
    const { items, ledger } = first();
    const handout = items.find((i) => i.id === "handout.copper-iud")!, patch = items.find((i) => i.id === "handout.patch")!;
    const record = (item: typeof handout) => ({ state: "approved", reviewer: "Fixture reviewer", role: "Fixture role", scope: "Fixture", date: "2026-01-02", basis: basis(item, items, SOURCES) });
    const decisions = { [handout.id]: record(handout), [patch.id]: record(patch) };
    expect(approvalOf(handout, items, {}, SOURCES)).toBe("pending review");
    expect(approvalOf(handout, items, decisions, SOURCES)).toBe("approved");
    for (const missing of ["reviewer", "role", "scope", "date", "basis"]) expect(approvalOf(handout, items, { [handout.id]: { ...record(handout), [missing]: "" } }, SOURCES), missing).not.toBe("approved");
    // Evidence alone never approves.
    expect(approvalOf({ ...handout, evidence: "supported" }, items, {}, SOURCES)).toBe("pending review");

    const now = again((r) => void (r[0].text = "The copper-iud teapot pours quickly into one blue cup."), ledger);
    const at = (id: string) => now.find((i) => i.id === id)!;
    expect(approvalOf(at(handout.id), now, decisions, SOURCES)).toBe("stale");
    expect(approvalOf(at(patch.id), now, decisions, SOURCES)).toBe("approved");
    expect(approvalOf(handout, items, decisions, { ...SOURCES, manual: "v2" })).toBe("stale");
    expect(approvalOf(handout, items, { [handout.id]: { state: "withdrawn" } }, SOURCES)).toBe("withdrawn");
    expect(dependents(items, [items[0].id])).toContain("pair.iuds");
  });

  it("writes a spreadsheet that reads back and runs no formulas", () => {
    const rows = [["id", "text"], ["a", 'Says "hi", then\nleaves'], ["b", "=1+1"]];
    expect(fromCsv(toCsv(rows))).toEqual([rows[0], rows[1], ["b", "'=1+1"]]);
  });
});

describe("taking something back after approval", () => {
  let root = "";
  const release = () => {
    root = mkdtempSync(path.join(tmpdir(), "ova-withdraw-"));
    vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.stubEnv("NODE_ENV", "production");
    writeRelease(path.join(root, "content", "reviewed"));
  };
  const withdraw = (more: object) => writeFileSync(path.join(root, "content", "reviewed", "withdrawn.json"), JSON.stringify({ schemaVersion: 1, methods: [], passages: [], decidedBy: "Fixture reviewer", decidedAt: "2026-02-01", ...more }));
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    if (root) rmSync(root, { recursive: true, force: true });
    root = "";
  });

  it("closes an old QR address and leaves the other guides alone", () => {
    release();
    expect(judge(["copper-iud"]).blockers).toEqual([]);
    withdraw({ methods: ["copper-iud"] });
    expect(judge(["copper-iud"]).blockers).toEqual([{ code: "withdrawn", methodId: "copper-iud" }]);
    expect(judge(["copper-iud", "hormonal-iud"]).blockers).toEqual([{ code: "withdrawn", methodId: "copper-iud" }]);
    expect(judge(["hormonal-iud"]).blockers).toEqual([]);
    expect(getLibrary()!.library.methods.map((m) => m.id)).not.toContain("copper-iud");
  });
  it("takes a guide or a single passage out of every answer", () => {
    const library = parseLibrary(makeApproved());
    const all = buildCorpus(library, null), id = all.passages.find((p) => p.subject === "patch")!.id;
    expect(buildCorpus(library, null, null, [id]).passages).toHaveLength(all.passages.length - 1);
    const less = buildCorpus(withoutWithdrawn(library, { schemaVersion: 1, methods: ["patch"], passages: [], decidedBy: "x", decidedAt: "2026-02-01" }), null);
    expect(less.passages.some((p) => p.subject === "patch")).toBe(false);
    expect(less.passages.some((p) => p.subject === "ring")).toBe(true);
  });
  it("shuts everything when the withdrawal file cannot be read, and never falls back to a draft", () => {
    release();
    writeFileSync(path.join(root, "content", "reviewed", "withdrawn.json"), "{");
    expect(() => getLibrary()).toThrow();
    expect(judge(["patch"]).blockers).toEqual([{ code: "no-release" }]);
  });
  it("has nothing to show when nothing is approved", () => {
    root = mkdtempSync(path.join(tmpdir(), "ova-empty-"));
    vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.stubEnv("NODE_ENV", "production");
    expect(getLibrary()).toBeNull();
    expect(judge(["patch"]).blockers).toEqual([{ code: "no-release" }]);
  });
});
