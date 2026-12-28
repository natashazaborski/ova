"use client";

import { useEffect, useState } from "react";
import { clearReturnPoint } from "@/lib/client/return-point";
import { choose, clearSlot, startSelection, type Slot } from "@/lib/compare-selection";
import type { MethodId } from "@/lib/content/ids";
import type { MethodCard } from "@/lib/content/selectors";
import { MethodArt } from "./art/method-art";
import { Icon } from "./icons";
import { SelectionTray } from "./selection-tray";

export function ComparePicker({ methods, a, b, change }: { methods: MethodCard[]; a: MethodId | null; b: MethodId | null; change?: Slot }) {
  const [selection, setSelection] = useState(() => startSelection(a, b, change));
  const find = (id: MethodId | null) => methods.find((m) => m.id === id) ?? null;
  const slots = [
    { slot: "a" as const, name: "First method", method: find(selection.a) },
    { slot: "b" as const, name: "Second method", method: find(selection.b) },
  ];

  // Picking a new pair is a fresh start, so forget the old row.
  useEffect(clearReturnPoint, []);

  return (
    <div>
      <div role="group" aria-label="Methods to compare" className="grid max-w-3xl grid-cols-2 gap-3 md:gap-5">
        {slots.map(({ slot, name, method }) => {
          const active = selection.active === slot;
          return (
            <div key={slot} className={`relative rounded-card border-2 bg-surface ${active ? "border-action" : method ? "border-rule" : "border-dashed border-rule"}`}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => setSelection((s) => ({ ...s, active: slot }))}
                className="flex min-h-20 w-full items-center gap-3 rounded-card p-3 pr-10 text-left"
              >
                {method && <MethodArt id={method.id} className="hidden h-14 w-[4.375rem] shrink-0 rounded-control sm:block" />}
                <span className="min-w-0">
                  <span className="block text-sm leading-5 text-ink-soft">{name}</span>
                  <span className={`block leading-6 font-semibold ${method ? "text-primary" : "text-action"}`}>
                    {method ? method.title : active ? "Choose below" : "Empty"}
                  </span>
                </span>
              </button>
              {method && (
                <button
                  type="button"
                  aria-label={`Remove ${method.title}`}
                  onClick={() => setSelection((s) => clearSlot(s, slot))}
                  className="absolute top-0 right-0 grid size-11 place-items-center rounded-full text-ink-soft hover:text-primary"
                >
                  <Icon name="close" className="size-4" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <ul aria-label="Methods" className="mt-8 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 md:gap-x-5 lg:grid-cols-4">
        {methods.map((m) => {
          const picked = selection.a === m.id || selection.b === m.id;
          return (
            <li key={m.id}>
              <button
                type="button"
                aria-pressed={picked}
                onClick={() => setSelection((s) => choose(s, m.id))}
                className="group block w-full rounded-card text-left"
              >
                <span className={`relative block overflow-hidden rounded-card ring-offset-2 ring-offset-canvas ${picked ? "ring-3 ring-action" : "group-hover:ring-2 group-hover:ring-rule"}`}>
                  <MethodArt id={m.id} className="aspect-[5/4]" />
                  {picked && (
                    <span className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-action text-white">
                      <Icon name="check" />
                    </span>
                  )}
                </span>
                <span className="mt-2.5 block font-heading leading-6 font-semibold text-primary">{m.title}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <SelectionTray a={slots[0].method} b={slots[1].method} onRemove={(m) => setSelection((s) => choose(s, m.id))} />
    </div>
  );
}
