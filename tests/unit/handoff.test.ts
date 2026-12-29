import jsQR from "jsqr";
import { existsSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { encode } from "uqr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST, type HandoffReply } from "@/app/api/handoff/route";
import { idleMinutes } from "@/lib/client/idle-minutes";
import { METHOD_IDS, type MethodId } from "@/lib/content/ids";
import { parseLibrary } from "@/lib/content/schema";
import { guidePath, guideSlug, publicOrigin, readSlug } from "@/lib/handoff/links";
import { judge } from "@/lib/handoff/registry";
import { todayInOntario } from "@/lib/handoff/release";
import { buildTakeHome, sourceParts } from "@/lib/handoff/take-home";
import { writeRelease } from "./approved";

describe("addresses", () => {
  it("covers all 11 guides and 55 pairs, one spelling each", () => {
    const seen = new Set<string>();
    for (const a of METHOD_IDS) {
      expect(readSlug(guideSlug([a])!)).toEqual([a]);
      for (const b of METHOD_IDS) {
        if (a === b) continue;
        expect(guideSlug([a, b])).toBe(guideSlug([b, a]));
        seen.add(guideSlug([a, b])!);
      }
    }
    expect(seen.size).toBe(55);
  });
  it.each(["", "patch--and--patch", "ring--and--patch", "patch--and--ring--and--shot", "../clinical", "patch?note=1", "PATCH", "sample"])("refuses %s", (slug) => expect(readSlug(slug)).toBeNull());
  it("accepts only a public https origin", () => {
    expect(publicOrigin("https://ova.example.ca/")).toBe("https://ova.example.ca");
    for (const bad of [undefined, "", "http://ova.example.ca", "https://localhost:3000", "https://127.0.0.1", "https://192.168.1.4", "https://[::1]", "https://clinic.local", "https://ova", "https://ova.example.ca/path", "https://ova.example.ca/?a=1", "https://me:pw@ova.example.ca", "javascript:alert(1)"]) expect(publicOrigin(bad), String(bad)).toBeNull();
  });
  it("makes a QR code that reads back as the same address", () => {
    const url = `https://ova.example.ca${guidePath(["hormonal-iud", "copper-iud"])}`;
    const { data, size } = encode(url, { ecc: "M", border: 4 });
    const scale = 4, width = size * scale, pixels = new Uint8ClampedArray(width * width * 4);
    for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) pixels.set([...Array(3).fill(data[Math.floor(y / scale)][Math.floor(x / scale)] ? 0 : 255), 255], (y * width + x) * 4);
    expect(jsQR(pixels, width, width)?.data).toBe(url);
  });
});

describe("release locks, on real files", () => {
  let root: string;
  const folder = () => path.join(root, "content", "reviewed");
  const ask = async (ids: unknown, init: RequestInit = {}) => {
    const response = await POST(new Request("http://localhost:3000/api/handoff", { method: "POST", headers: { host: "localhost:3000" }, body: JSON.stringify({ ids }), ...init }));
    return { status: response.status, headers: response.headers, body: (await response.json()) as HandoffReply };
  };
  const codes = (ids: MethodId[]) => judge(ids).blockers.map((b) => b.code);
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "ova-release-"));
    vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.stubEnv("OVA_PUBLIC_ORIGIN", "https://ova.example.ca");
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  it("opens only when everything is in place", async () => {
    writeRelease(folder());
    const { body, headers } = await ask(["ring", "patch"]);
    expect(body).toMatchObject({ origin: "https://ova.example.ca", url: "https://ova.example.ca/take-home/patch--and--ring", blockers: [] });
    expect(body.guide).toMatchObject({ stage: "approved", questions: ["Fixture question?"] });
    expect(headers.get("cache-control")).toBe("no-store");
  });
  it("stays shut with nothing approved, or no public address", async () => {
    expect((await ask(["patch"])).body).toMatchObject({ url: null, guide: null, blockers: [{ code: "no-release" }] });
    writeRelease(folder());
    unlinkSync(path.join(folder(), "take-home.json"));
    expect(codes(["patch"])).toEqual(["no-release"]);
    writeRelease(folder());
    vi.stubEnv("OVA_PUBLIC_ORIGIN", "https://localhost:3000");
    expect((await ask(["patch"])).body).toMatchObject({ url: null, guide: null, origin: null, blockers: [{ code: "no-origin" }] });
  });
  it("shuts the moment a guide is withdrawn, expired, early or missing", () => {
    writeRelease(folder(), { edit: (r) => {
      r.guides.patch!.status = "withdrawn";
      r.guides.ring!.expiresAt = todayInOntario();
      r.guides.shot!.approvedAt = "2098-01-01";
      delete r.guides.implant;
    } });
    expect([codes(["patch"]), codes(["ring"]), codes(["shot"]), codes(["implant"]), codes(["condoms"])]).toEqual([["withdrawn"], ["expired"], ["not-yet"], ["not-published"], []]);
    // One bad half closes the pair.
    expect(judge(["condoms", "patch"]).blockers).toEqual([{ code: "withdrawn", methodId: "patch" }]);
  });
  it("shuts if one word of the guides changes after approval", () => {
    writeRelease(folder());
    const file = path.join(folder(), "library.json");
    writeFileSync(file, readFileSync(file, "utf8").replace("Summary patch.", "Summary patch, edited."));
    expect(codes(["ring"])).toEqual(["changed"]);
  });
  it("shuts on a damaged or unapproved file", () => {
    writeRelease(folder());
    const file = path.join(folder(), "take-home.json");
    writeFileSync(file, readFileSync(file, "utf8").replace('"questions"', '"notes":"x","questions"'));
    expect(codes(["ring"])).toEqual(["no-release"]);
    writeRelease(folder());
    writeFileSync(path.join(folder(), "library.json"), readFileSync(path.join(folder(), "library.json"), "utf8").replace('"publishable":true', '"publishable":false'));
    expect(codes(["ring"])).toEqual(["no-release"]);
  });
  it("leaves out pictures and sources that were not approved", () => {
    writeRelease(folder(), { edit: (r) => Object.assign(r.guides.patch!, { illustration: false, sources: false }) });
    const { library, release } = judge(["patch"]);
    expect(buildTakeHome(library!, ["patch"], release)!.methods[0]).toMatchObject({ art: null, sources: null });
  });
  it.each([[["patch", "patch"]], [["patch", "ring", "shot"]], [["nope"]], [[]], ["patch"], [null]])("refuses %j", async (ids) => expect((await ask(ids)).status).toBe(400));
  it("refuses other sites and extra fields", async () => {
    writeRelease(folder());
    expect((await ask(["patch"], { headers: { host: "localhost:3000", origin: "https://elsewhere.example" } })).status).toBe(403);
    expect((await ask(["patch"], { body: JSON.stringify({ ids: ["patch"], note: "x" }) })).status).toBe(400);
  });
});

const DRAFT = "content/drafts/Ova-Content-Draft.json";
describe.skipIf(!existsSync(DRAFT))("the handout keeps the guide's own words", () => {
  const library = parseLibrary(JSON.parse(readFileSync(DRAFT, "utf8")));
  it("copies warnings and numbers unchanged, for every method and pair", () => {
    for (const a of METHOD_IDS) for (const b of METHOD_IDS) {
      const ids = a === b ? [a] : [a, b];
      const guide = buildTakeHome(library, ids, null)!;
      expect(guide.stage).toBe("draft");
      for (const m of guide.methods) {
        const source = library.methods.find((x) => x.id === m.key)!;
        expect(m.warnings).toBe(source.simple.sections["Good to know (warnings)"]);
        expect(m.check).toBe(source.simple.sections["Who should check first"]);
        if (ids.includes("emergency")) expect(m.measures).toBeNull();
      }
      expect(guide.purposeNote !== null).toBe(ids.length === 2 && ids.includes("emergency"));
      expect(guide.emergency).toContain("911");
    }
  });
  it("links only numbers that are cited", () => {
    expect(sourceParts("CDC US MEC 2024. PMID 39106314")).toEqual([{ text: "CDC US MEC 2024. " }, { text: "PMID 39106314", href: "https://pubmed.ncbi.nlm.nih.gov/39106314/" }]);
    expect(sourceParts("Farley et al. Lancet 1992;339:785")).toEqual([{ text: "Farley et al. Lancet 1992;339:785" }]);
  });
});

it("keeps the idle time between one minute and an hour", () => {
  expect([undefined, "", "abc", "0", "0.2", "8", "500"].map(idleMinutes)).toEqual([5, 5, 5, 1, 1, 8, 60]);
});
