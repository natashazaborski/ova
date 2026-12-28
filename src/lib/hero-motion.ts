export const MAX_ROTATION_DEG = 18;

/**
 * Progress of the opening sequence, from scroll position to 0–1 separation.
 * Still for the first 20%, quadratic ease to 80%, then settled.
 */
export function heroSeparation(scrollY: number, viewportHeight: number): number {
  if (viewportHeight <= 0) return 0;
  const p = Math.min(1, Math.max(0, scrollY / (viewportHeight * 0.8)));
  const t = Math.min(1, Math.max(0, (p - 0.2) / 0.6));
  return t * t;
}
