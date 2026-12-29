"use client";

import type { CSSProperties, ReactNode } from "react";

/**
 * One switch for every either-or choice: method, picture type, view, idea.
 * The raised part slides to what was chosen, so it is clear what changed.
 */
export function Segmented<T extends string>({ label, options, value, onChange, size = "small", className = "" }: { label: string; options: readonly (readonly [id: T, name: ReactNode])[]; value: T | null; onChange: (id: T) => void; size?: "small" | "large"; className?: string }) {
  const index = options.findIndex(([id]) => id === value);
  return (
    <div role="group" aria-label={label} data-size={size} className={`segmented ${className}`} style={{ "--count": options.length, "--index": Math.max(0, index) } as CSSProperties}>
      {index >= 0 && <span aria-hidden="true" className="segmented-thumb" />}
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}
