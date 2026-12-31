/**
 * The rules of the clinical review record. Pure functions, no files, so tests
 * can prove them with made-up content.
 *
 * Two things are kept apart on purpose:
 *   evidence  what published sources say: supported, partial, conflicting, unverified
 *   approval  what a named person decided: draft, pending review, changes requested,
 *             approved, stale, withdrawn
 * Evidence never turns into approval.
 */
import { createHash } from "node:crypto";

export const EVIDENCE = ["supported", "partial", "conflicting", "unverified"];
export const APPROVAL = ["draft", "pending review", "changes requested", "approved", "stale", "withdrawn"];

/** Spacing and bold marks are layout. Words, numbers and punctuation are not. */
export const tidy = (text) => String(text).replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
export const fingerprint = (value) => createHash("sha256").update(typeof value === "string" ? tidy(value) : JSON.stringify(value)).digest("hex").slice(0, 16);

const SMALL = new Set("a an and are as at be by can for from has have if in into is it its more most no not of on or so than that the their they this to too up use used very with you your".split(" "));
const words = (text) => tidy(text).toLowerCase().match(/[a-z0-9]+/g) ?? [];
const slug = (text) => words(text).filter((w) => !SMALL.has(w)).slice(0, 5).join("-") || "item";
const alike = (a, b) => {
  const x = new Set(words(a)), y = new Set(words(b));
  const both = [...x].filter((w) => y.has(w)).length;
  return both / (x.size + y.size - both || 1);
};

/**
 * Gives every item an ID that outlives its position and its wording.
 * Exact words first, then the closest old wording in the same place, then new.
 * Retired IDs stay in the ledger, so one is never handed to something else.
 */
export function assignIds(raw, ledger = {}) {
  const next = structuredClone(ledger);
  const byKey = new Map(), taken = new Set();
  const give = (item, id) => {
    taken.add(id);
    byKey.set(item.key, id);
    next[id] = { scope: item.scope ?? null, text: item.text };
  };
  const loose = raw.filter((item) => {
    if (item.id) give(item, item.id);
    return !item.id;
  });
  const left = loose.filter((item) => {
    const old = Object.keys(ledger).find((id) => !taken.has(id) && ledger[id].scope === item.scope && fingerprint(ledger[id].text) === fingerprint(item.text));
    if (old) give(item, old);
    return !old;
  });
  const pairs = left
    .flatMap((item) => Object.keys(ledger).filter((id) => !taken.has(id) && ledger[id].scope === item.scope).map((id) => ({ item, id, near: alike(ledger[id].text, item.text) })))
    .filter((p) => p.near >= 0.4)
    .sort((a, b) => b.near - a.near);
  for (const { item, id } of pairs) if (!byKey.has(item.key) && !taken.has(id)) give(item, id);
  for (const item of left) {
    if (byKey.has(item.key)) continue;
    const base = `${item.scope}.${slug(item.text)}`;
    let id = base;
    for (let n = 2; id in next; n++) id = `${base}-${n}`;
    give(item, id);
  }
  const items = raw.map(({ key, uses = [], ...item }) => ({ ...item, id: byKey.get(key), fp: fingerprint(item.text), uses: [...new Set(uses.map((k) => byKey.get(k)).filter(Boolean))].sort() }));
  return { items, ledger: next };
}

/** Everything that rests on these IDs, near or far. */
export function dependents(items, ids) {
  const users = new Map();
  for (const item of items) for (const up of item.uses) users.set(up, [...(users.get(up) ?? []), item.id]);
  const found = new Set(), queue = [...ids];
  while (queue.length) for (const id of users.get(queue.pop()) ?? []) if (!found.has(id) && !ids.includes(id)) {
    found.add(id);
    queue.push(id);
  }
  return [...found].sort();
}

/** Compares two runs. Layout changes ask for a look at the page, not a new medical review. */
export function compareRuns(before, items, sources = {}) {
  const was = new Map(before.items.map((i) => [i.id, i])), is = new Map(items.map((i) => [i.id, i]));
  const layout = (i) => i.kind === "layout";
  const added = items.filter((i) => !was.has(i.id) && !layout(i)).map((i) => i.id);
  const changed = items.filter((i) => was.has(i.id) && was.get(i.id).fp !== i.fp && !layout(i)).map((i) => i.id);
  const removed = before.items.filter((i) => !is.has(i.id) && !layout(i)).map((i) => i.id);
  const old = before.sources ?? {};
  const movedSources = [...new Set([...Object.keys(old), ...Object.keys(sources)])].filter((k) => old[k] !== sources[k]);
  const resting = items.filter((i) => (i.sources ?? []).some((s) => movedSources.includes(s))).map((i) => i.id);
  const orphans = before.items.filter((i) => is.has(i.id) && (i.sources ?? []).some((s) => movedSources.includes(s) && !(s in sources))).map((i) => i.id);
  const remapped = items.filter((i) => was.has(i.id) && !changed.includes(i.id) && !layout(i) && JSON.stringify(was.get(i.id).uses) !== JSON.stringify(i.uses)).map((i) => i.id);
  const sourced = [...new Set([...resting, ...orphans])];
  const roots = [...new Set([...added, ...changed, ...remapped, ...sourced])];
  const downstream = [...new Set([...dependents(items, roots), ...dependents(before.items, removed).filter((id) => is.has(id))])].filter((id) => !roots.includes(id));
  const looks = items.filter((i) => layout(i) && was.get(i.id)?.fp !== i.fp).map((i) => i.id);
  return { added, changed, removed, remapped, movedSources, sourced, downstream, looks };
}
export const isQuiet = (d) => Object.values(d).every((list) => list.length === 0);

/** What an approval was given for: these words, everything under them, and these sources. */
export function basis(item, items, sources = {}) {
  const byId = items instanceof Map ? items : new Map(items.map((i) => [i.id, i]));
  const seen = new Set(), parts = [];
  (function walk(id) {
    if (seen.has(id)) return;
    seen.add(id);
    const it = byId.get(id);
    parts.push(`${id}:${it?.fp ?? "gone"}`, ...(it?.sources ?? []).map((s) => `${s}@${sources[s] ?? "gone"}`));
    for (const up of it?.uses ?? []) walk(up);
  })(item.id);
  return fingerprint(parts.sort().join("|"));
}

const NAMED = ["reviewer", "role", "scope", "date", "basis"];
/** Only a full record of a person's decision counts. Anything less is still waiting. */
export function approvalOf(item, items, decisions = {}, sources = {}) {
  const d = decisions[item.id];
  if (!d) return item.queued === false ? "draft" : "pending review";
  if (d.state === "withdrawn") return "withdrawn";
  if (!NAMED.every((k) => typeof d[k] === "string" && d[k].trim())) return "pending review";
  if (d.basis !== basis(item, items, sources)) return "stale";
  return d.state === "approved" || d.state === "changes requested" ? d.state : "pending review";
}

/* ---------- CSV that spreadsheets open safely ---------- */
export const toCsv = (rows) => "\uFEFF" + rows.map((r) => r.map((c) => {
  const text = String(c ?? "");
  // A leading = + - @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}).join(",")).join("\r\n") + "\r\n";
export function fromCsv(text) {
  const rows = [[]];
  let cell = "", quoted = false;
  for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === "," || c === "\n") {
      rows.at(-1).push(cell);
      cell = "";
      if (c === "\n") rows.push([]);
    } else if (c !== "\r") cell += c;
  }
  if (cell || rows.at(-1).length) rows.at(-1).push(cell);
  return rows.filter((r) => r.length > 1 || r[0]);
}
