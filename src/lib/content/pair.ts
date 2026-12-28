import { isMethodId, type MethodId } from "./ids";

export type PairProblem = { kind: "unknown"; value: string } | { kind: "duplicate"; id: MethodId };
export type ResolvedPair = { a: MethodId | null; b: MethodId | null; problems: PairProblem[] };

/** Turns raw URL values into a safe pair. Bad values empty their own slot only. */
export function resolvePair(rawA: unknown, rawB: unknown): ResolvedPair {
  const problems: PairProblem[] = [];
  const read = (raw: unknown): MethodId | null => {
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value === undefined || value === null || value === "") return null;
    if (isMethodId(value)) return value;
    problems.push({ kind: "unknown", value: String(value).slice(0, 40) });
    return null;
  };
  const a = read(rawA);
  let b = read(rawB);
  if (a && a === b) {
    problems.push({ kind: "duplicate", id: a });
    b = null;
  }
  return { a, b, problems };
}
