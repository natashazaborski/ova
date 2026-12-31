import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, test } from "vitest";
import { groqSettings, writeWithGroq, type Attempt } from "@/lib/ask/groq";
import type { Writer } from "@/lib/ask/respond";
import { CASES, EXTRA } from "../ova/cases";
import file from "../ova/Ova-10-Test-Cases.json";
import { run, type Input, type Row } from "../ova/run";
import { fileSettings } from "./settings";

/**
 * Opt-in: `npm run test:ova:live`. Sends the made-up test questions, and
 * facts written from public sources, to Groq. It uses real quota. It never
 * prints the key. OVA_ONLY=OVA10-012,X03 runs a few.
 */
const settings = groqSettings(fileSettings());
const only = process.env.OVA_ONLY?.split(",") ?? null, gap = Number(process.env.OVA_GAP ?? 7000);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test.skipIf(!settings)("the same cases, with the real service", async () => {
  const calls: (Attempt & { id: string })[] = [];
  let now = "";
  const writer: Writer = (turn) => writeWithGroq(turn, settings!, undefined, undefined, (a) => calls.push({ ...a, id: now }));
  const inputs: Input[] = [...file.cases.filter((c) => !CASES[c.id].browser).map((c) => ({ ...c, ...CASES[c.id] })), ...EXTRA].filter((c) => !only || only.includes(c.id));
  const rows: Row[] = [];
  for (const input of inputs) {
    now = input.id;
    const before = calls.length;
    const row = await run(input, writer);
    rows.push(row);
    const used = calls.slice(before);
    console.log(`${row.status === "passed" ? "ok  " : "MISS"} ${row.id} [${row.mode}; ${row.via}; ${used.map((u) => `${u.model.slice(-4)} ${u.ms}ms ${u.result}${u.reason ? ` ${u.reason} «${u.words ?? ""}»` : ""}`).join(" | ") || "no call"}]${row.failed.length ? ` ${row.failed.join("; ")}` : ""}${row.said.map((s, i) => `\n       ${row.turns[i]}\n         → ${s}`).join("")}${row.picture ? `\n         [${row.picture}]` : ""}`);
    // Groq counts words per minute, so a pause keeps the run honest.
    if (used.length) await wait(gap * row.turns.length);
  }
  mkdirSync("content/drafts/ova10", { recursive: true });
  // A partial run replaces those cases and keeps every call, so earlier misses stay on record.
  const OUT = "content/drafts/ova10/live.json", old: { rows: Row[]; calls: (Attempt & { id: string })[]; misses?: object[] } | null = only && existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  const fixed = (old?.rows ?? []).filter((r) => r.status === "failed" && rows.some((n) => n.id === r.id)).map((r) => ({ id: r.id, failed: r.failed, said: r.said }));
  writeFileSync(OUT, JSON.stringify({ date: new Date().toISOString(), model: settings!.model, rows: [...(old?.rows ?? []).filter((r) => !rows.some((n) => n.id === r.id)), ...rows].sort((a, b) => a.id.localeCompare(b.id)), calls: [...(old?.calls ?? []), ...calls], misses: [...(old?.misses ?? []), ...fixed] }, null, 1));
  console.log(`${rows.filter((r) => r.status === "passed").length} of ${rows.length} passed. ${calls.length} calls to Groq.`);
  expect(rows.length).toBeGreaterThan(0);
}, 3_600_000);
