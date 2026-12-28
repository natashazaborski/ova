import type { MethodId } from "./content/ids";

export type Slot = "a" | "b";
export type Selection = { a: MethodId | null; b: MethodId | null; active: Slot };

export function startSelection(a: MethodId | null, b: MethodId | null, change?: Slot): Selection {
  return { a, b, active: change ?? (a ? "b" : "a") };
}

/**
 * Choosing fills the active slot. Choosing something already picked removes
 * it, so the same method can never sit in both slots.
 */
export function choose(state: Selection, id: MethodId): Selection {
  if (state.a === id) return { ...state, a: null, active: "a" };
  if (state.b === id) return { ...state, b: null, active: "b" };
  const next = { ...state, [state.active]: id };
  return { ...next, active: !next.a ? "a" : !next.b ? "b" : state.active };
}

export function clearSlot(state: Selection, slot: Slot): Selection {
  return { ...state, [slot]: null, active: slot };
}

export const countChosen = (state: Selection) => Number(Boolean(state.a)) + Number(Boolean(state.b));
