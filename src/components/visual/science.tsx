"use client";

import type { ReactNode } from "react";
import { useVisual } from "./visual-context";

/** One switch for the whole page: the full guide's wording, and the picture that goes with it. */
export function ScienceSwitch() {
  const { science, setScience } = useVisual();
  return (
    <button type="button" aria-expanded={science} onClick={() => setScience(!science)} className="link-action mt-2 no-underline! hover:underline!">
      {science ? "Hide the science" : "See the science"} <span aria-hidden="true" className="text-xl leading-none">{science ? "−" : "+"}</span>
    </button>
  );
}

/** Part of the full guide. Stays in the page while hidden, so nothing is ever missing from it. */
export function Science({ title, children }: { title?: string; children: ReactNode }) {
  const { science } = useVisual();
  return (
    <div data-science hidden={!science} className="mt-5 border-l-[3px] border-action/35 pl-5">
      {title && <h3 className="mb-2 font-semibold text-primary">{title}</h3>}
      {children}
    </div>
  );
}
