import { expect, it } from "vitest";
import cases from "./recall.json";
import { indexOf, openTurn } from "@/lib/ask/write";
import { clean, findTopic, keywords } from "@/lib/ask/topics";
import { draft } from "./run";
import type { AskContext } from "@/lib/ask/types";

/** How often the facts an answer needs reach the writer, for each way of choosing them. */
it("puts the needed facts in front of the writer", () => {
  const facts = draft.facts!, index = indexOf(facts), miss: string[] = [];
  let need = 0;
  const got = { words: [0, 0], index: [0, 0], offered: 0 };
  for (const [method, question, ids] of cases.cases as [string, string, string[]][]) {
    const q = clean(question), pool = facts.facts.filter((f) => f.about === method || f.about === "body"), found = index.search(q), topic = findTopic(q), words = new Set(keywords(q));
    const old = pool.map((f) => ({ id: f.id, s: keywords(`${f.says} ${f.id.replace(/[.-]/g, " ")}`).filter((w) => words.has(w)).length * 3 + (topic && f.topics.includes(topic) ? 2 : 0) })).sort((a, b) => b.s - a.s).map((r) => r.id);
    const now = pool.map((f) => ({ id: f.id, s: (found.get(f.id) ?? 0) + (topic && f.topics.includes(topic) ? 2 : 0) })).sort((a, b) => b.s - a.s).map((r) => r.id);
    const context: AskContext = { page: "guide", on: [method as "patch"], pair: [], methodId: method as "patch", variant: null, topic: null, phrase: null };
    const offered = [...openTurn({ question, context, mode: "groq" }, draft.corpus, facts, "draft").offered.values()].map((f) => f.id);
    for (const id of ids) {
      expect(facts.facts.some((f) => f.id === id), id).toBe(true);
      need += 1;
      [5, 10].forEach((n, i) => { got.words[i] += Number(old.slice(0, n).includes(id)); got.index[i] += Number(now.slice(0, n).includes(id)); });
      if (offered.includes(id)) got.offered += 1; else miss.push(`${question} → ${id}`);
    }
  }
  const of = (n: number) => `${n}/${need} (${Math.round((n / need) * 100)}%)`;
  console.log(`Needed facts found. Word matching: ${of(got.words[0])} in the top 5, ${of(got.words[1])} in the top 10. Index: ${of(got.index[0])} in the top 5, ${of(got.index[1])} in the top 10. What the writer is given: ${of(got.offered)}.${miss.length ? ` Missed: ${miss.join("; ")}` : ""}`);
  expect(got.index[0]).toBeGreaterThanOrEqual(got.words[0]);
  expect(got.offered / need).toBeGreaterThanOrEqual(0.95);
});
