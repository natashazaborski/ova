export type LabelPoint = { id: string; x: number; y: number };
export type PlacedLabel = LabelPoint & { side: "left" | "right"; labelY: number };

/**
 * Puts labels in two tidy columns outside the model. Each takes the nearer
 * side and keeps its order, and neighbours are pushed apart until none touch.
 */
export function layoutLabels(points: LabelPoint[], size: { width: number; top: number; bottom: number; gap: number }): PlacedLabel[] {
  const middle = size.width / 2;
  return (["left", "right"] as const).flatMap((side) => {
    const column = points
      .filter((p) => (p.x < middle ? "left" : "right") === side)
      .sort((a, b) => a.y - b.y)
      .map((p) => ({ ...p, side, labelY: Math.min(size.bottom, Math.max(size.top, p.y)) }));
    for (let i = 1; i < column.length; i++) column[i].labelY = Math.max(column[i].labelY, column[i - 1].labelY + size.gap);
    let limit = size.bottom;
    for (let i = column.length - 1; i >= 0; i--) {
      column[i].labelY = Math.min(column[i].labelY, limit);
      limit = column[i].labelY - size.gap;
    }
    return column;
  });
}
