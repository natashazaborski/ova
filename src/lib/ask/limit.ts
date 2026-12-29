/** A small in-memory limit. One process, no storage, no visitor records kept. */
export function createLimiter(max: number, windowMs: number, now: () => number = Date.now) {
  const seen = new Map<string, number[]>();
  return (key: string): boolean => {
    const since = now() - windowMs;
    if (seen.size > 500) for (const [k, times] of seen) if (times[times.length - 1] < since) seen.delete(k);
    const recent = (seen.get(key) ?? []).filter((t) => t > since);
    if (recent.length >= max) return false;
    seen.set(key, [...recent, now()]);
    return true;
  };
}
