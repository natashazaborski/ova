export const IDLE_DEFAULT = 5;
/** Minutes without a touch before the visit ends. One to sixty. */
export const idleMinutes = (raw: string | undefined) => {
  const n = Number(raw);
  return raw?.trim() && Number.isFinite(n) ? Math.min(60, Math.max(1, n)) : IDLE_DEFAULT;
};
