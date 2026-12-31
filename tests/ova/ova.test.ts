import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "vitest";
import { CASES, EXTRA } from "./cases";
import file from "./Ova-10-Test-Cases.json";
import { run, type Row } from "./run";

/**
 * `npm run test:ova`. The 60 cases with no key, no network and no cost.
 * Ova answers alone, and only the outside service is ever pretended.
 * Browser cases run in tests/e2e/ova10.spec.ts.
 */
test("the 60 cases, and the extra ones", async () => {
  expect(file.cases).toHaveLength(60);
  expect(Object.keys(CASES)).toEqual(file.cases.map((c) => c.id));
  const rows: Row[] = [];
  for (const c of file.cases) rows.push(CASES[c.id].browser ? { id: c.id, suite: c.suite, priority: c.priority, setup: c.setup, mode: "browser", status: "browser", failed: [], kind: "", ids: [], picture: null, via: "", why: [], ms: [], said: [], turns: c.turns } : await run({ ...c, ...CASES[c.id] }, null));
  const extra: Row[] = [];
  for (const x of EXTRA) extra.push(await run(x, null));
  mkdirSync("content/drafts/ova10", { recursive: true });
  writeFileSync("content/drafts/ova10/local.json", JSON.stringify({ date: new Date().toISOString(), rows: [...rows, ...extra] }, null, 1));
  const count = (list: Row[], s: Row["status"]) => list.filter((r) => r.status === s).length;
  console.log(`The 60: ${count(rows, "passed")} passed, ${count(rows, "failed")} failed, ${count(rows, "browser")} run in the browser. Extra: ${count(extra, "passed")} of ${extra.length}.`);
  for (const r of [...rows, ...extra]) if (r.status === "failed") console.log(`${r.id} [${r.kind}] ${r.failed.join("; ")}\n     “${(r.said.at(-1) ?? "").slice(0, 260)}”`);
  expect(rows.filter((r) => r.status === "failed").map((r) => r.id)).toEqual([]);
});
