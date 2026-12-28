"use client";

import { useEffect, useState } from "react";
import { clearReturnPoint } from "@/lib/client/return-point";
import { choose, clearSlot, startSelection, type Slot } from "@/lib/compare-selection";
import type { MethodId } from "@/lib/content/ids";
import type { MethodCard } from "@/lib/content/selectors";
import { MethodArt } from "./art/method-art";
import { Icon } from "./icons";
import { SelectionTray } from "./selection-tray";
import { Shelf } from "./shelf";

export function ComparePicker({ methods, a, b, change }: { methods: MethodCard[]; a: MethodId | null; b: MethodId | null; change?: Slot }) {
  const [selection, setSelection] = useState(() => startSelection(a, b, change));
  const find = (id: MethodId | null) => methods.find((m) => m.id === id) ?? null;
  const slots = [
    { slot: "a" as const, name: "First method", method: find(selection.a) },
    { slot: "b" as const, name: "Second method", method: find(selection.b) },
  ];

  // Picking a new pair is a fresh start, so forget the old place.
  useEffect(clearReturnPoint, []);

  return (
    <div>
      <div role="group" aria-label="Methods to compare" className="grid max-w-3xl grid-cols-2 gap-x-4 md:gap-x-10">
        {slots.map(({ slot, name, method }) => {
          const active = selection.active === slot;
          return (
            <div key={slot} className={`relative border-b-[3px] transition-colors ${active ? "border-action" : "border-rule"}`}>
              <button type="button" aria-pressed={active} onClick={() => setSelection((s) => ({ ...s, active: slot }))} className="flex min-h-[72px] w-full items-center gap-3 py-2 pr-9 text-left">
                {method && <MethodArt id={method.id} className="hidden w-20 shrink-0 sm:block" />}
                <span className="min-w-0">
                  <span className="block text-[0.9375rem] leading-5 text-ink-soft">{name}</span>
                  <span className={`block leading-snug font-semibold ${method ? "text-primary" : "text-action"}`}>{method ? method.title : active ? "Choose below" : "Empty"}</span>
                </span>
              </button>
              {method && (
                <button type="button" aria-label={`Clear ${name.toLowerCase()}`} onClick={() => setSelection((s) => clearSlot(s, slot))} className="absolute top-1/2 right-0 grid size-11 -translate-y-1/2 place-items-center rounded-full text-ink-soft hover:text-primary">
                  <Icon name="close" className="size-4" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-6 md:mt-10">
        <Shelf
          methods={methods}
          renderItem={(m, object) => {
            const picked = selection.a === m.id || selection.b === m.id;
            return (
              <button
                type="button"
                aria-pressed={picked}
                onClick={() => setSelection((s) => choose(s, m.id))}
                className={`group relative block w-full rounded-card pt-1 pb-3 transition-colors ${picked ? "bg-selected" : ""}`}
              >
                {object}
                {picked && (
                  <span className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-action text-white">
                    <Icon name="check" />
                  </span>
                )}
              </button>
            );
          }}
        />
      </div>
      <SelectionTray a={slots[0].method} b={slots[1].method} onRemove={(m) => setSelection((s) => choose(s, m.id))} />
    </div>
  );
}
