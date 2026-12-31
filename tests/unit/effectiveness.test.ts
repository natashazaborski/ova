import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answerFigures } from "@/lib/ask/figures";
import { buildCorpus } from "@/lib/ask/corpus";
import type { AskContext } from "@/lib/ask/types";
import { effectiveOf, effectsOf, numbersBlockers, numbersLeft, numbersSchema, type NumberRecord, type Numbers } from "@/lib/content/effectiveness";
import type { MethodId } from "@/lib/content/ids";
import { parseLibrary } from "@/lib/content/schema";
import { checkCare } from "@/lib/ask/care";
import { makeLibrary } from "./fixture";

const review = { state: "draft" as const, reviewer: null, date: null, decision: null };
const record = (id: string, more: Partial<NumberRecord> = {}): NumberRecord => ({ id, method: "patch", variant: null, outcome: "pregnancy", basis: "typical", horizon: "first-year", population: "people", denominator: 100, value: { shape: "about", low: 7, high: 7 }, words: "7", source: "a", at: "p. 1", use: "shown", note: null, review, ...more });
const source = (publisher: string) => ({ title: "Fixture page", publisher, url: "https://example.org/a", date: null, jurisdiction: "Fixture" });
const make = (records: NumberRecord[], more: object = {}) => ({ schemaVersion: 1, version: "t", date: "2026-01-01", status: "draft", publishable: false, reviewedBy: null, reviewedAt: null, notes: "Fixture", sources: { a: source("A"), b: source("B") }, records, correctUse: Object.fromEntries([...new Set(records.map((r) => r.method))].map((m) => [m, { text: "Changing it on time.", sources: [{ key: "a", at: "p. 1" }], review }])), ...more });
const TWO = [record("patch.typical"), record("patch.correct", { basis: "correct", value: { shape: "about", low: 0.3, high: 0.3 }, words: "0.3" })];
const numbers = (records = TWO) => numbersSchema.parse(make(records));

describe("turning pregnancies into “effective”", () => {
  const turn = (value: NumberRecord["value"], more: Partial<NumberRecord> = {}) => effectiveOf(record("x", { value, ...more }));
  it("takes them from 100, exactly", () => {
    expect(turn({ shape: "about", low: 7, high: 7 })).toEqual({ shape: "about", low: 93, high: 93 });
    expect(turn({ shape: "about", low: 0.3, high: 0.3 })).toEqual({ shape: "about", low: 99.7, high: 99.7 });
    expect(turn({ shape: "about", low: 3, high: 3 }, { denominator: 1000 })).toEqual({ shape: "about", low: 99.7, high: 99.7 });
  });
  it("turns ranges and “under” the other way round", () => {
    expect(turn({ shape: "range", low: 0.1, high: 0.4 })).toEqual({ shape: "range", low: 99.6, high: 99.9 });
    expect(turn({ shape: "under", low: null, high: 1 })).toEqual({ shape: "under", low: null, high: 99 });
    expect(effectsOf(numbers([record("patch.typical", { value: { shape: "under", low: null, high: 1 } })])).patch![0].typical).toMatchObject({ effective: "over 99%", pregnant: "under 1%", people: "fewer than 1 in 100 people" });
  });
  it("will not touch ten-year or one-time figures", () => {
    for (const horizon of ["ten-years", "one-event"] as const) expect(turn({ shape: "about", low: 2, high: 2 }, { horizon })).toBeNull();
    expect(() => numbers([record("patch.typical", { horizon: "ten-years" })])).toThrow(/not one/);
  });
  it("refuses two shown figures for the same thing, so nothing is averaged", () => expect(() => numbers([...TWO, record("patch.typical.b", { source: "b", value: { shape: "about", low: 9, high: 9 } })])).toThrow(/shown twice/));
});

describe("who may see a figure", () => {
  it("shows nobody a source that was not chosen", () => {
    const n = numbers([...TWO, record("patch.typical.b", { source: "b", use: "other", value: { shape: "about", low: 9, high: 9 } })]);
    expect(JSON.stringify(effectsOf(n))).not.toMatch(/91%|"9%"/);
  });
  it("blocks release until every shown figure has its own approval", () => {
    const yes = { state: "approved" as const, reviewer: "Fixture", date: "2026-01-02", decision: "keep" };
    const half = make([{ ...TWO[0], review: yes }, TWO[1]], { status: "approved", publishable: true, reviewedBy: "Fixture", reviewedAt: "2026-01-02" });
    expect(numbersBlockers(numbersSchema.parse(half))).toEqual(["patch.correct is not approved", "the words about using patch correctly are not approved"]);
  });
  it("takes a withdrawn figure or method away at once", () => {
    expect(effectsOf(numbersLeft(numbers(), { methods: [], passages: ["number.patch.correct"] })).patch![0].correct).toBeNull();
    expect(effectsOf(numbersLeft(numbers(), { methods: ["patch"], passages: [] }))).toEqual({});
  });
});

const guide = (methodId: MethodId, more: Partial<AskContext> = {}): AskContext => ({ page: "guide", on: [methodId], pair: [], methodId, variant: null, topic: null, phrase: null, ...more });
const corpusOf = (n: Numbers) => buildCorpus(parseLibrary(makeLibrary()), null, null, [], effectsOf(n));
function chat(n: Numbers, context: AskContext, mode: "local" | "groq" = "groq") {
  const corpus = corpusOf(n), history: { q: string; a: string | null }[] = [];
  return (question: string) => {
    const reply = answerFigures({ question, context, mode, history: history.slice(-4) }, corpus, "draft");
    if (reply) context = reply.context;
    history.push({ q: question, a: reply?.chat?.text ?? null });
    return reply?.chat?.text ?? null;
  };
}
describe("a conversation about how well it works", () => {
  it("keeps the subject, the year and the kind of use through short follow-ups", () => {
    const ask = chat(numbers(), guide("patch"));
    expect(ask("How effective is the patch at preventing pregnancy?")).toBe("With typical use, the patch is about 93% effective in the first year. That means about 7 in 100 people using it get pregnant.");
    expect(ask("as a percentage?")).toBe("That’s about 93% effective in the first year with typical use. The pregnancy rate is about 7%.");
    expect(ask("Does that mean I have a 7% chance every time?")).toBe("No. That number covers a whole year of typical use across a group of people. It can’t tell you the chance for one time.");
    expect(ask("what about perfect use?")).toMatch(/99\.7%.*first year/);
    expect(ask("in percent?")).toMatch(/99\.7%.*correct use/);
  });
  it.each(["as a percentage?", "As a percent", "what's that in %", "and in percent?", "can you give me that as a percentage"])("understands “%s” after an old answer with only people in it", (q) => {
    const corpus = corpusOf(numbers());
    const reply = answerFigures({ question: q, context: guide("patch"), mode: "groq", history: [{ q: "How effective is the patch at preventing pregnancy?", a: "About 7 in 100 people get pregnant in the first year with typical use." }] }, corpus, "draft");
    expect(reply?.chat?.text).toMatch(/93%.*first year.*typical use/);
  });
  it("gives no number for one late dose, and none for several years", () => {
    const ask = chat(numbers(), guide("patch"));
    ask("how effective is it?");
    expect(ask("and over five years?")).toMatch(/first year only/);
    expect(ask("how effective is it if I change it two hours late?")).toMatch(/no percentage for that/i);
  });
  it("leaves anything with more to it alone", () => {
    for (const q of ["How does the patch work?", "What are the side effects?", "How effective is it if I smoke?", "Why does it stop pregnancy?", "How effective is it and what are the side effects?"]) expect(chat(numbers(), guide("patch"))(q), q).toBeNull();
  });
  it("does not turn a side effect into a percentage of pregnancy", () => expect(chat(numbers(), guide("patch", { topic: "sideEffects" }))("as a percentage?")).toBeNull());
  it("has nothing to say about a withdrawn method", () => expect(chat(numbersLeft(numbers(), { methods: ["patch"], passages: [] }), guide("patch"))("how effective is it?")).toBeNull());
  it("does not take a quoted chance for a medical history", () => {
    expect(checkCare("Does that mean I have a 7% chance every time?")).toBeNull();
    expect(checkCare("I have high blood pressure, can I use it?")).toBe("personal");
  });
});

const FILE = "content/drafts/Ova-Effectiveness.v1.json";
describe.skipIf(!existsSync(FILE))("the draft figures", () => {
  const json = (f: string) => JSON.parse(readFileSync(f, "utf8"));
  const n = existsSync(FILE) ? numbersSchema.parse(json(FILE)) : numbers(), library = existsSync(FILE) ? parseLibrary(json("content/drafts/Ova-Content-Draft.json")) : parseLibrary(makeLibrary());
  it("shows exactly the typical-use figures in the guides", () => {
    for (const m of library.methods) {
      const mine = n.records.filter((r) => r.use === "shown" && r.basis === "typical" && r.method === m.id).map((r) => r.words);
      expect(mine.join(", "), m.id).toBe(m.comparisonMode === "event-only" ? "" : m.displayDraft.annualTypicalUseRaw);
      for (const r of n.records.filter((x) => x.use === "shown" && x.basis === "typical" && x.method === m.id)) for (const v of [r.value.low, r.value.high]) if (v !== null) expect(r.words, r.id).toContain(String(v));
    }
  });
  it("claims no approval, and has one figure where daily use is not in play", () => {
    expect(numbersBlockers(n).length).toBeGreaterThan(20);
    const e = effectsOf(n);
    for (const m of ["implant", "hormonal-iud", "copper-iud", "permanent"] as const) expect(e[m]![0].correct, m).toBeNull();
    expect(e.emergency).toBeUndefined();
    expect(e.condoms!.map((x) => [x.label, x.typical.effective, x.correct!.effective])).toEqual([["External condoms", "87%", "98%"], ["Internal condoms", "79%", "95%"]]);
    expect(e.patch![0]).toMatchObject({ typical: { effective: "93%" }, correct: { effective: "99.7%" } });
  });
  it("names a published page only where that page gives the same figure", () => {
    for (const r of Object.values(effectsOf(n)).flat()) for (const m of r.typical.matches) expect(m.words.includes("91") || m.words.startsWith("9"), `${r.method} ${m.publisher}`).toBe(false);
  });
});

describe.skipIf(!existsSync(FILE))("questions with a figure or a slip in them, with AI on", () => {
  it("looks up the figure, and has only the rest written", async () => {
    const { draft } = await import("../ova/run"), { respond } = await import("@/lib/ask/respond");
    const asked: string[] = [];
    const reply = await respond({ question: "how well does it work and can you feel it during sex?", context: guide("ring"), mode: "groq" }, draft, async (turn) => {
      asked.push(turn.request.question);
      const id = [...turn.offered].find(([, f]) => f.id === "ring.feel")![0], say = "Some partners can feel the ring during sex.";
      return { kind: "answer", reply: say, facts: [id], picture: null, about: ["ring"], topic: null, next: [], command: null, parts: [{ say, facts: [id] }], missing: null };
    });
    expect(asked).toEqual(["can you feel it during sex?"]);
    expect(reply.chat?.text).toBe("With typical use, the ring is about 93% effective in the first year. That means about 7 in 100 people using it get pregnant. Some partners can feel the ring during sex.");
    expect(reply.excerpts.map((e) => e.passageId)).toEqual(["number.ring.typical", "fact.ring.feel"]);
  });
  it("quotes the label for a late patch, with every condition, and asks no service", async () => {
    const { draft } = await import("../ova/run"), { respond } = await import("@/lib/ask/respond");
    const reply = await respond({ question: "What if I change it two hours late?", context: guide("patch"), mode: "groq" }, draft, async () => { throw new Error("asked"); });
    const text = reply.excerpts.map((e) => e.text).join(" ");
    expect(reply.fellBack).toBe(false);
    expect(text).toMatch(/week two or three/);
    expect(text).toMatch(/first patch of a new cycle/);
    expect(text).not.toMatch(/%|\bpill\b/);
  });
});
