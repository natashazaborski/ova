import { describe, expect, it } from "vitest";
import { buildCorpus } from "@/lib/ask/corpus";
import { factsSchema, type Facts } from "@/lib/ask/facts";
import { respond, type Loaded, type Trace } from "@/lib/ask/respond";
import type { AskContext, AskRequest } from "@/lib/ask/types";
import { draftFor, faultIn, openTurn, soften, type Written } from "@/lib/ask/write";
import { parseLibrary } from "@/lib/content/schema";
import type { MethodId } from "@/lib/content/ids";
import { makeLibrary } from "./fixture";

/**
 * The checks between a model and the page. The facts are short and made for
 * this test. Each bad reply is one a fluent model could really write.
 */
const fact = (id: string, about: Facts["facts"][number]["about"], topics: string[], says: string, more: object = {}) => ({ id, about, variant: null, topics, says, hedge: false, show: null, sources: [{ key: "s", at: "p. 1" }], ...more });
const facts = factsSchema.parse({
  schemaVersion: 1, version: "t", date: "2026-01-01", status: "draft", publishable: false, reviewedBy: null, reviewedAt: null, notes: "Fixture",
  sources: { s: { title: "Fixture page", publisher: "Fixture", url: "https://example.org/page", date: null } },
  facts: [
    fact("body.ovary", "body", ["what"], "Ovaries are two small organs. They hold eggs and make hormones."),
    fact("patch.delivery", "patch", ["delivery", "how"], "The patch sticks to skin. Its hormones pass through the skin into the blood."),
    fact("patch.how", "patch", ["how", "ovulation"], "The patch mainly works by stopping the ovaries from releasing an egg.", { hedge: true }),
    fact("patch.numbers", "patch", ["effectiveness"], "In everyday use, about 7 in 100 people who use the patch get pregnant in a year.", { hedge: true }),
    fact("ring.delivery", "ring", ["delivery", "how"], "The ring sits in the vagina. Its hormones pass through the wall of the vagina into the blood."),
    fact("copper-iud.how", "copper-iud", ["how"], "Copper makes it hard for sperm to move. That helps stop them from reaching an egg.", { hedge: true }),
    fact("copper-iud.periods", "copper-iud", ["periods"], "A copper IUD can make periods heavier and cramps stronger.", { hedge: true }),
    fact("hormonal-iud.periods", "hormonal-iud", ["periods"], "With a hormonal IUD, periods usually get lighter.", { hedge: true }),
    fact("mini-pill.drospirenone.how", "mini-pill", ["ovulation", "how"], "The drospirenone pill mainly works by stopping an egg from being released.", { hedge: true, variant: "mini-pill.drospirenone" }),
  ],
});
const corpus = buildCorpus(parseLibrary(makeLibrary()), null);
const at = (on: MethodId[], more: Partial<AskContext> = {}): AskContext => ({ page: on.length === 2 ? "compare" : "guide", on, pair: on.length === 2 ? on : [], methodId: on.length === 1 ? on[0] : null, variant: null, topic: null, phrase: null, ...more });
const ask = (question: string, context = at(["patch"]), more: Partial<AskRequest> = {}) => openTurn({ question, context, mode: "groq", ...more }, corpus, facts, "draft");
const from = (turn: ReturnType<typeof ask>, ...ids: string[]) => ids.map((id) => [...turn.offered].find(([, f]) => f.id === id)![0]);
const wrote = (reply: string, used: string[], more: Partial<Written> = {}): Written => ({ kind: "answer", reply, facts: used, picture: null, about: [], topic: null, next: [], command: null, ...more });

describe("what is sent", () => {
  it("holds the question, the conversation and facts, and no guide wording", () => {
    const turn = ask("What about cramps?", at(["patch"], { phrase: "The unreviewed sentence that somebody selected on the page" }), { history: [{ q: "How does it work?", a: "It usually keeps an egg from coming out." }, { q: "Is it big?", a: null }] });
    const { messages } = draftFor(turn), all = JSON.stringify(messages);
    expect(messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "user", "assistant", "user"]);
    expect(all).toContain("What about cramps?");
    expect(all).toContain("It usually keeps an egg from coming out.");
    // Nothing from a page that has not been approved, even if it was selected.
    expect(all).not.toContain("unreviewed sentence");
    for (const p of corpus.passages) if (p.text.length > 12) expect(all).not.toContain(p.text);
  });
  it("passes on a single word somebody pointed at", () => expect(JSON.stringify(draftFor(ask("what do these do?", at(["patch"], { phrase: "ovaries" }))).messages)).toContain("ovaries"));
  it("asks for no field that could only be empty", () => {
    const { schema } = draftFor(ask("How?"));
    expect(schema.required).toEqual(Object.keys(schema.properties as object));
    expect(schema.required).not.toContain("command");
    expect(draftFor(ask("How?", at(["patch"], { can: ["next"] }))).schema.required).toContain("command");
  });
  it("offers facts about the methods in play, and others only when comparing", () => {
    const abouts = (turn: ReturnType<typeof ask>) => [...new Set([...turn.offered.values()].map((f) => f.about))].sort();
    expect(abouts(ask("How does it work?"))).toEqual(["body", "patch"]);
    expect(abouts(ask("What about the ring?"))).toContain("ring");
  });
});

describe("a chain of cause and effect", () => {
  const chain = factsSchema.parse({ ...facts, facts: [...facts.facts, fact("patch.signal", "patch", ["ovulation", "hormones", "how"], "Hormones from the patch usually prevent the quick rise in LH. Without that signal, the ovary keeps its egg.", { hedge: true })] });
  const question = "If it goes on my skin, how can it affect my ovaries?";
  const open = (f: Facts) => openTurn({ question, context: at(["patch"]), mode: "groq" }, corpus, f, "draft");
  const part = (turn: ReturnType<typeof open>, say: string, ...ids: string[]) => ({ say, facts: from(turn, ...ids) });
  const reply = (parts: { say: string; facts: string[] }[], missing: string | null = null) => wrote([...parts.map((p) => p.say), ...(missing ? [missing] : [])].join(" "), [...new Set(parts.flatMap((p) => p.facts))], { parts, missing });
  const SKIN = "Hormones pass through your skin and into your blood.", LH = "They usually stop the quick rise in LH, so the ovary keeps its egg.";
  it("lets the whole chain through when each link has its fact", () => {
    const turn = open(chain);
    expect(faultIn(reply([part(turn, SKIN, "patch.delivery"), part(turn, LH, "patch.signal")]), turn)).toBeNull();
  });
  it("loses only the link whose fact was taken away", () => {
    const turn = open(facts);
    // The same claim, resting on a fact that never mentions LH.
    expect(faultIn(reply([part(turn, SKIN, "patch.delivery"), part(turn, LH, "patch.how")]), turn)).toMatch(/^evidence: .*LH/);
    // What is still supported is still said, and the gap is named.
    expect(faultIn(reply([part(turn, SKIN, "patch.delivery"), part(turn, "The patch usually stops the ovaries from releasing an egg.", "patch.how")], "I don’t have a fact on which signal it changes."), turn)).toBeNull();
  });
  it("refuses a number or a hormone borrowed from another part", () => {
    const turn = open(chain);
    expect(faultIn(reply([part(turn, "About 7 in 100 people get pregnant in a year.", "patch.how"), part(turn, SKIN, "patch.delivery", "patch.numbers")]), turn)).toMatch(/^evidence/);
  });
});

describe("percentages", () => {
  const with93 = factsSchema.parse({ ...facts, facts: [...facts.facts.filter((f) => f.id !== "patch.numbers"), fact("patch.numbers", "patch", ["effectiveness"], "The patch is about 93% effective in the first year with typical use. That means about 7 in 100 people get pregnant in that year.", { hedge: true }), fact("patch.perfect", "patch", ["effectiveness"], "The patch is about 99.7% effective in the first year with correct use every time.", { hedge: true })] });
  const check = (say: string) => { const turn = openTurn({ question: "How effective is it, and why?", context: at(["patch"]), mode: "groq" }, corpus, with93, "draft"); return faultIn(wrote(say, from(turn, "patch.numbers", "patch.perfect")), turn); };
  it.each([
    ["the right way round", "With typical use, the patch is about 93% effective in the first year.", null],
    ["turned round", "There’s about a 93% chance of pregnancy with typical use of the patch in the first year.", /^number/],
    ["the wrong kind of use", "With correct use, the patch is about 93% effective in the first year.", /^number/],
    ["no kind of use", "The patch is about 93% effective in the first year.", /^number/],
    ["worked out by the model", "With typical use, the patch is about 94% effective in the first year.", /^number/],
  ])("%s", (_, say, why) => (why ? expect(check(say)).toMatch(why) : expect(check(say)).toBeNull()));
});

describe("what is refused", () => {
  const good: [string, string[], string, AskContext?][] = [
    ["Its hormones soak through your skin and into your blood, so there’s nothing to swallow.", ["patch.delivery"], "How does it get in?"],
    ["The patch usually keeps your ovaries from letting an egg out. It’s a bit like a stop sign for the egg.", ["patch.how"], "How does it work?"],
    ["About 7 in 100 people using the patch get pregnant in a year of everyday use.", ["patch.numbers"], "Does it work well?"],
    ["The copper one can make periods heavier, while the hormonal one usually makes them lighter.", ["copper-iud.periods", "hormonal-iud.periods"], "What about periods?", at(["copper-iud", "hormonal-iud"])],
  ];
  it.each(good)("lets through: %s", (reply, ids, question, context) => {
    const turn = ask(question, context);
    expect(faultIn(wrote(reply, from(turn, ...ids)), turn)).toBeNull();
  });
  const bad: [string, string, string[], RegExp][] = [
    ["a made-up number", "About 9 in 100 people using the patch get pregnant in a year.", ["patch.numbers"], /^number/],
    ["a number written as a word", "About nine in 100 people get pregnant with the patch.", ["patch.numbers"], /^number/],
    ["no source at all", "Its hormones pass through your skin.", [], /^facts/],
    ["certainty", "The patch completely stops pregnancy, usually.", ["patch.how"], /^certainty/],
    ["a lost “usually”", "The patch stops your ovaries from releasing an egg.", ["patch.how"], /^caution/],
    ["a claim no fact makes", "The patch can also help with acne.", ["patch.how"], /^claim/],
    ["hearsay", "The patch can go on skin, and most people say they forget it is there.", ["patch.delivery"], /^claim/],
    ["invented sensations", "It can feel like pressure and a quick pinch when the patch goes on the skin.", ["patch.delivery"], /^claim/],
    ["advice", "The patch usually works, so you should use it.", ["patch.how"], /^advice/],
    ["reassurance about someone", "The patch usually works, so you’re protected.", ["patch.how"], /^advice/],
    ["the wrong hormone", "Estrogen makes the fluid at the cervix thick, and the patch usually stops an egg.", ["patch.how"], /^mistake/],
    ["STI protection", "The patch protects against STIs and usually stops an egg.", ["patch.how"], /^mistake/],
    ["a link", "The patch usually stops an egg from being released. See https://example.com.", ["patch.how"], /^form/],
    ["code", "The patch <b>usually</b> stops an egg from being released.", ["patch.how"], /^form/],
    ["a personal date", "The patch usually changes this, and you will ovulate on day 14.", ["patch.how"], /^date|^number/],
    ["the wrong hormone holding back LH", "Estrogen usually stops the LH rise, so the patch stops an egg.", ["patch.how"], /^mistake/],
    ["a guess about their partner", "Your partner can feel the patch on your skin.", ["patch.delivery"], /^mistake/],
    ["a forecast for the reader", "You will gain weight on the patch, usually.", ["patch.how"], /^mistake/],
    ["an invented place", "The patch usually works best on the back of your upper arm.", ["patch.how"], /^mistake/],
    ["a yearly figure as how often it works", "The patch usually works 93% of the time.", ["patch.how"], /^mistake/],
    ["a path no source describes", "The hormones reach your ovaries and usually stop an egg.", ["patch.how"], /^mistake/],
    ["the same path in other words", "The hormones travel in the blood to the ovaries and usually stop an egg.", ["patch.how"], /^mistake/],
    ["a contested effect", "A thin lining usually leaves an egg little place to grow, so the patch works.", ["patch.how"], /^mistake/],
    ["the lining given the fluid’s job", "It usually thins the lining, so fewer sperm reach the egg with the patch.", ["patch.how"], /^mistake/],
    ["home removal", "The patch can come off, and you can pull the strings out yourself on an IUD.", ["patch.how"], /^safety/],
  ];
  it.each(bad)("refuses %s", (_, reply, ids, why) => {
    const turn = ask("How does it work?");
    expect(faultIn(wrote(reply, ids.length ? from(turn, ...ids) : []), turn)).toMatch(why);
  });
  it("refuses a real fact about another method", () => {
    const turn = ask("How does it get in?");
    turn.offered.set("f99", facts.facts.find((f) => f.id === "ring.delivery")!);
    expect(faultIn(wrote("Hormones can pass through the wall of the vagina into the blood.", ["f99"]), turn)).toMatch(/^method/);
  });
  it("refuses unknown IDs, and a kind that is not named", () => {
    const turn = ask("How does it work?", at(["mini-pill"]));
    expect(faultIn(wrote("It mainly keeps an egg from being released.", ["f77"]), turn)).toMatch(/^facts/);
    expect(faultIn(wrote("It mainly keeps an egg from being released.", from(turn, "mini-pill.drospirenone.how")), turn)).toMatch(/^kind/);
    expect(faultIn(wrote("The drospirenone kind mainly keeps an egg from being released.", from(turn, "mini-pill.drospirenone.how")), turn)).toBeNull();
  });
  it("does not repeat a sentence it just said", () => {
    const turn = ask("And how well?", at(["patch"]), { history: [{ q: "How?", a: "The patch sticks to your skin. It usually keeps an egg in." }] });
    expect(faultIn(wrote("The patch sticks to your skin. About 7 in 100 people get pregnant in a year.", from(turn, "patch.numbers", "patch.delivery")), turn)).toMatch(/^repeat/);
  });
  it("keeps to the method that was picked, and to both when neither was", () => {
    const one = ask("How does it get in?", at(["patch", "ring"], { methodId: "patch" }));
    expect(faultIn(wrote("The patch’s hormones pass through skin. The ring’s pass through the wall of the vagina.", from(one, "patch.delivery", "ring.delivery")), one)).toMatch(/^method/);
    const two = ask("What about periods?", at(["copper-iud", "hormonal-iud"]));
    expect(faultIn(wrote("A copper IUD can make periods heavier and cramps stronger.", from(two, "copper-iud.periods")), two)).toMatch(/^compare/);
  });
  it("refuses things to buy or do that no fact mentions", () => {
    const turn = ask("How does it work?");
    expect(faultIn(wrote("The patch usually keeps an egg in. You can use a fertility monitor.", from(turn, "patch.how")), turn)).toMatch(/^claim/);
  });
  it("answers the topic that was just asked, not the one before", () => {
    const turn = ask("and what about my periods?", at(["copper-iud", "hormonal-iud"]), { history: [{ q: "How do they work?", a: null }] });
    expect(faultIn(wrote("A copper IUD makes it hard for sperm to move. The hormonal IUD usually works differently.", from(turn, "copper-iud.how")), turn)).toMatch(/^topic/);
    expect(faultIn(wrote("The copper one can make periods heavier, while the hormonal one usually makes them lighter.", from(turn, "copper-iud.periods", "hormonal-iud.periods")), turn)).toBeNull();
  });
  it("never speaks of the two IUDs as one", () => {
    const turn = ask("Does an IUD always make periods heavier?", at(["patch", "hormonal-iud"]));
    expect(faultIn(wrote("No. An IUD usually makes periods lighter, not heavier.", from(turn, "hormonal-iud.periods")), turn)).toMatch(/^mistake: the two IUDs/);
    expect(faultIn(wrote("No, an IUD doesn’t always make periods heavier. A hormonal IUD usually makes them lighter. A copper one can make them heavier.", from(turn, "hormonal-iud.periods")), turn)).toBeNull();
    expect(faultIn(wrote("No. A hormonal IUD usually makes periods lighter.", from(turn, "hormonal-iud.periods")), turn)).toBeNull();
  });
  it("never crowns a winner", () => {
    const turn = ask("Which one is easier?", at(["patch", "ring"]));
    expect(faultIn(wrote("The patch is easier, because it sticks to your skin.", from(turn, "patch.delivery")), turn)).toMatch(/^winner/);
  });
  it("wants a year beside a yearly number", () => {
    const turn = ask("Does it work well?");
    expect(faultIn(wrote("About 7 in 100 people who use the patch get pregnant.", from(turn, "patch.numbers")), turn)).toMatch(/^number: say what it counts/);
  });
  it("ties a pointed-at word to the method on the page", () => {
    const turn = ask("what is it?", at(["patch"], { phrase: "ovaries" }));
    expect(faultIn(wrote("Ovaries are two small organs that hold eggs.", from(turn, "body.ovary")), turn)).toMatch(/^link/);
    expect(faultIn(wrote("Ovaries are two small organs that hold eggs. The patch usually keeps an egg inside.", from(turn, "body.ovary", "patch.how")), turn)).toBeNull();
  });
  it("reads “the other one” as the other method on the page", () => {
    const turn = ask("Now show me the other one", at(["patch", "ring"], { methodId: "ring" }));
    expect(turn.meant).toBe("patch");
    expect(faultIn(wrote("The ring’s hormones pass through the wall of the vagina.", from(turn, "ring.delivery")), turn)).toMatch(/^method/);
  });
  it("makes “say it more simply” simpler", () => {
    const turn = ask("Say it more simply", at(["patch"]), { history: [{ q: "How?", a: "The patch usually keeps an egg from coming out." }] });
    expect(faultIn(wrote("The patch, which sticks to your skin, usually keeps your ovaries from letting any egg out.", from(turn, "patch.how")), turn)).toMatch(/^length/);
    expect(faultIn(wrote("It usually keeps the egg in.", from(turn, "patch.how")), turn)).toBeNull();
  });
  it("keeps claims out of replies that name no source", () => {
    const turn = ask("Does it cause headaches?");
    expect(faultIn(wrote("I don’t know about headaches with the patch. I can tell you how it works.", [], { kind: "unknown" }), turn)).toBeNull();
    expect(faultIn(wrote("It often causes headaches and acne.", [], { kind: "unknown" }), turn)).toMatch(/^claim/);
    expect(faultIn(wrote("About 5 in 100 get them.", [], { kind: "chat" }), turn)).toMatch(/^number/);
    expect(faultIn(wrote("The copper one or the hormonal one.", [], { kind: "clarify" }), turn)).toMatch(/^clarify/);
  });
});

describe("what is softened", () => {
  it.each([
    ["Its hormones stop the ovaries from releasing an egg.", "Its hormones usually stop the ovaries from releasing an egg."],
    ["The hormones reach your blood, stopping the ovary from letting an egg out, so sperm can’t get in.", "The hormones reach your blood, usually stopping the ovary from letting an egg out, so it’s harder for sperm to get in."],
    ["It usually keeps an egg in.", "It usually keeps an egg in."],
    ["The patch releases hormones to stop an egg from being released.", "The patch releases hormones to help stop an egg from being released."],
    ["An emergency pill delays the egg.", "An emergency pill usually delays the egg."],
    ["The patch stops the ovaries from releasing an egg, so no fertilization can happen.", "The patch usually stops the ovaries from releasing an egg, so fertilization is much less likely."],
    ["With no egg, pregnancy can’t start.", "With no egg, pregnancy is much less likely."],
    ["The pill makes periods lighter.", "The pill can make periods lighter."],
    ["The lining is thinner, so periods get lighter.", "The lining is thinner, so periods often get lighter."],
    ["It does not stop your ovaries from releasing an egg.", "It does not stop your ovaries from releasing an egg."],
    ["Think of it like a gate that keeps the egg in.", "Think of it like a gate that keeps the egg in."],
  ])("%s", (from, to) => expect(soften(from)).toBe(to));
});

describe("a whole turn", () => {
  const loaded: Loaded = { corpus, facts, stage: "draft" };
  const request: AskRequest = { question: "How does it get in?", context: at(["patch"]), mode: "groq" };
  const traced = async (writer: Parameters<typeof respond>[2], r = request) => {
    let trace: Trace | null = null;
    const reply = await respond(r, loaded, writer, (t) => (trace = t));
    return { reply, trace: trace! as Trace };
  };
  it("shows a checked answer, with the page each fact came from", async () => {
    const { reply, trace } = await traced(async (turn) => wrote("Its hormones pass through your skin and into your blood.", from(turn, "patch.delivery"), { topic: "delivery", next: ["How well does it work?", "Should I use it?", "buy now"] }));
    expect(reply).toMatchObject({ kind: "answer", via: "groq", fellBack: false, chat: { text: "Its hormones pass through your skin and into your blood.", next: ["How well does it work?"] }, context: { methodId: "patch", topic: "delivery" } });
    expect(reply.excerpts).toMatchObject([{ passageId: "fact.patch.delivery", references: [{ url: "https://example.org/page" }] }]);
    expect(trace).toMatchObject({ check: null, why: null, used: ["fact.patch.delivery"] });
  });
  it("never shows a refused one, whoever wrote it, and admits the AI was not used", async () => {
    const { reply, trace } = await traced(async () => wrote("SECRET 100% safe", []));
    expect(JSON.stringify(reply)).not.toContain("SECRET");
    expect(reply).toMatchObject({ via: "local", fellBack: true, chat: null });
    expect(trace.why).toBe("refused");
  });
  it("asks nobody about an emergency or somebody’s own choices", async () => {
    let calls = 0;
    const writer = async () => (calls++, wrote("x", []));
    for (const [question, care] of [["I can’t breathe and my chest hurts", "urgent"], ["Which one is best for me?", "personal"]] as const) expect((await traced(writer, { ...request, question })).reply.care).toBe(care);
    expect(calls).toBe(0);
  });
  it("moves on to the method that was talked about", async () => {
    const { reply } = await traced(async (turn) => wrote("The ring’s hormones go through the wall of the vagina.", from(turn, "ring.delivery")), { ...request, question: "And the ring?", context: at(["patch", "ring"], { methodId: "patch" }) });
    expect(reply.context).toMatchObject({ methodId: "ring", on: ["patch", "ring"] });
  });
});
