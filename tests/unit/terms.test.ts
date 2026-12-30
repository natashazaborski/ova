import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { plainSchema } from "@/lib/content/plain";
import { buildMatcher } from "@/lib/content/terms";
import { warningSigns } from "@/lib/content/words";
import { SHARED_PARAGRAPHS } from "@/lib/content/schema";

const words = [
  { id: "ovary", names: ["ovary", "ovaries"] }, { id: "uterine lining", names: ["uterine lining", "lining"] }, { id: "uterus", names: ["uterus"] },
  { id: "LH", names: ["LH", "luteinizing hormone"] }, { id: "hormone", names: ["hormone", "hormones"] }, { id: "IUD", names: ["IUD", "IUDs"] }, { id: "egg", names: ["egg", "eggs"] },
];
const mark = buildMatcher(words);
const found = (text: string) => mark(text).flatMap((p) => (p.termId ? [`${p.text}>${p.termId}`] : []));

describe("marking words", () => {
  it("knows plurals and capitals, and keeps every character", () => {
    expect(found("Ovaries hold eggs. IUDs differ.")).toEqual(["Ovaries>ovary", "eggs>egg", "IUDs>IUD"]);
    const text = "The uterine lining, an ovary and LH (luteinizing hormone).";
    expect(mark(text).map((p) => p.text).join("")).toBe(text);
  });
  it("takes the longest phrase, and marks each term once", () => {
    expect(found("The uterine lining is a lining.")).toEqual(["uterine lining>uterine lining"]);
    expect(found("Luteinizing hormone is a hormone, and LH is the same.")).toEqual(["Luteinizing hormone>LH", "hormone>hormone"]);
  });
  it("never matches part of a word, or lower-case letters that spell a short form", () => {
    expect(found("Eggplant, declining, ovarylike, LHR and lh.")).toEqual([]);
  });
  it("can carry what is already marked from one block to the next", () => {
    const used = new Set<string>();
    expect(mark("An egg.", used).some((p) => p.termId)).toBe(true);
    expect(mark("Another egg.", used).some((p) => p.termId)).toBe(false);
  });
});

const PLAIN = "content/drafts/Ova-Plain-English.v1.json", DRAFT = "content/drafts/Ova-Content-Draft.json";
describe.skipIf(!existsSync(PLAIN) || !existsSync(DRAFT))("the word list", () => {
  const plain = existsSync(PLAIN) ? plainSchema.parse(JSON.parse(readFileSync(PLAIN, "utf8"))) : null!;
  const all = () => buildMatcher(Object.entries(plain.glossary).map(([id, t]) => ({ id, names: [id, ...t.aliases] })));
  it("explains the words a first-time reader meets", () => {
    const ids = new Set(all()("ovaries uterine lining pituitary gland estrogen progestin LH FSH cervix cervical mucus hypothalamus fallopian tubes ovulation STIs IUD follicles nausea spotting").flatMap((p) => p.termId ?? []));
    expect(ids.size).toBe(17);
  });
  it("covers every term in the professional glossary, and keeps its scientific wording", () => {
    const glossary = JSON.parse(readFileSync(DRAFT, "utf8")).glossary as { term: string }[];
    const names = Object.entries(plain.glossary).flatMap(([id, t]) => [id, ...t.aliases]).map((n) => n.toLowerCase());
    for (const { term } of glossary) expect(names, term).toContain(term.toLowerCase());
  });
  it("opens out the emergency line without losing a sign", () => {
    const intro = JSON.parse(readFileSync(DRAFT, "utf8")).sharedGuidance.intro as string;
    const line = intro.split(/\n{2,}/).find((p) => p.startsWith(SHARED_PARAGRAPHS.emergency))!;
    const { lead, signs, rest } = warningSigns(line)!;
    const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    // Rebuilt, it is the same line. Only commas and the last "or" became a list.
    expect(letters(`${lead}${signs.slice(0, -1).join("")}or${signs.at(-1)}${rest}`)).toBe(letters(line));
    expect(signs).toContain("chest pain");
  });
});
