/**
 * Where to put someone back when they return from a guide to a comparison.
 * Held in memory only, so it disappears on reload and is never stored.
 */
type ReturnPoint = { pair: string; focusKey: string; scrollY: number };

let point: ReturnPoint | null = null;

export const saveReturnPoint = (next: ReturnPoint) => void (point = next);
export const readReturnPoint = (pair: string) => (point?.pair === pair ? point : null);
export const clearReturnPoint = () => void (point = null);
