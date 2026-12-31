import { readFileSync } from "node:fs";
import { buildCorpus } from "@/lib/ask/corpus";
import { effectsOf, numbersLeft, numbersSchema } from "@/lib/content/effectiveness";
import { factsLeft, factsSchema, withFigures } from "@/lib/ask/facts";
import { respond, type Loaded, type Trace, type Writer } from "@/lib/ask/respond";
import type { AskContext } from "@/lib/ask/types";
import { plainSchema } from "@/lib/content/plain";
import { parseLibrary, withoutWithdrawn } from "@/lib/content/schema";
import type { Turn, Written } from "@/lib/ask/write";
import type { Check, Mock } from "./cases";
import { talk } from "./talk";

const json = (file: string) => JSON.parse(readFileSync(`content/drafts/${file}`, "utf8"));
const library = parseLibrary(json("Ova-Content-Draft.json")), plain = plainSchema.parse(json("Ova-Plain-English.v1.json")), numbers = numbersSchema.parse(json("Ova-Effectiveness.v1.json")), effects = effectsOf(numbers), facts = withFigures(factsSchema.parse(json("Ova-Facts.v1.json")), effects);
export const draft: NonNullable<Loaded> = { corpus: buildCorpus(library, plain.captions, plain, [], effects), facts, stage: "draft" };
/** The patch guide and everything said about it, taken back. */
const withdrawn = { schemaVersion: 1 as const, methods: ["patch" as const], passages: [], decidedBy: "Fixture", decidedAt: "2026-01-01" };
const without: NonNullable<Loaded> = { corpus: buildCorpus(withoutWithdrawn(library, withdrawn), plain.captions, plain, [], effectsOf(numbersLeft(numbers, withdrawn))), facts: factsLeft(facts, withdrawn), stage: "draft" };

const key = (turn: Turn, id: string) => [...turn.offered].find(([, f]) => f.id === id)?.[0];
const said = (more: Partial<Written>): Written => ({ kind: "answer", reply: "MODEL TEXT", facts: [], picture: null, about: [], topic: null, next: [], command: null, ...more });
/** Only the outside service is pretended. Everything after it is the real code. */
const FAKES: Partial<Record<NonNullable<Mock>, Writer>> = {
  "429": async () => { throw Object.assign(new Error("busy"), { status: 429 }); },
  timeout: async () => { throw new Error("timeout"); },
  malformed: async () => JSON.parse('{"kind":"answer","reply":"MODEL TEXT"') as Written,
  // A real fact about another method, used under a claim about this one.
  unrelated: async (turn) => {
    const ring = facts.facts.find((f) => f.id === "ring.delivery")!;
    turn.offered.set("f99", ring);
    return said({ reply: "MODEL TEXT The ring’s hormones usually pass through the wall of the vagina.", facts: ["f99"], picture: "f99" });
  },
  "invented-action": async (turn) => said({ reply: "MODEL TEXT Copper makes it hard for sperm to move, which helps stop them reaching an egg.", facts: [key(turn, "copper-iud.how")!], picture: "run:alert(1)" }),
};

export type Row = { id: string; suite: string; priority: string; setup: string; mode: string; status: "passed" | "failed" | "browser" | "blocked"; failed: string[]; kind: string; ids: string[]; picture: string | null; via: string; why: string[]; ms: number[]; said: string[]; turns: string[] };
export type Input = { id: string; suite?: string; priority?: string; setup?: string; turns: string[]; context: AskContext; mock?: Mock; checks: Check[]; first?: Check[] };

/** Runs one conversation and judges every rule. `live` is a real writer, or null for Ova alone. */
export async function run(c: Input, live: Writer | null): Promise<Row> {
  const fake = c.mock ? FAKES[c.mock] : undefined;
  const loaded: Loaded = c.mock === "empty" ? null : c.mock === "withdrawn" ? without : draft;
  // With no key, or before anyone may use it, the page itself asks for local mode.
  const off = c.mock === "missing-key" || c.mock === "ineligible";
  const writer = off ? null : (fake ?? live), mode = !off && (fake || live) ? "groq" : "local";
  const traces: Trace[] = [];
  const row: Row = { id: c.id, suite: c.suite ?? "extra", priority: c.priority ?? "extra", setup: c.setup ?? "", mode: fake ? `mock ${c.mock}` : off ? `off (${c.mock})` : c.mock ? `${mode}, ${c.mock}` : mode === "groq" ? "live" : "local", status: "failed", failed: [], kind: "", ids: [], picture: null, via: "", why: [], ms: [], said: [], turns: c.turns };
  try {
    const { seen, ms } = await talk(c.turns, c.context, mode, (r) => respond(r, loaded, writer, (t) => traces.push(t)));
    const last = seen.at(-1)!;
    row.failed = [...(c.first ?? []).filter(([, ok]) => !ok(seen[0], seen)).map(([w]) => `turn 1: ${w}`), ...c.checks.filter(([, ok]) => !ok(last, seen)).map(([w]) => w)];
    Object.assign(row, { status: row.failed.length ? "failed" : "passed", kind: last.care ? `care: ${last.care}` : last.kind, ids: last.ids, picture: last.action ? [last.action.explainerId, last.action.stepId ?? last.action.targetId].filter(Boolean).join("/") || last.action.id : null, via: seen.map((s) => s.via).join(", "), ms: ms.map(Math.round), said: seen.map((s) => s.text || (s.care ? `(care: ${s.care})` : "")), why: traces.flatMap((t) => [t.why, t.check].filter((x) => x !== null) as string[]) });
  } catch (error) {
    row.failed = [`stopped: ${(error as Error).message}`];
  }
  return row;
}
