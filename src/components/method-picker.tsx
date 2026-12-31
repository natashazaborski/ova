"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { MethodId } from "@/lib/content/ids";
import { MethodArt } from "./art/method-art";
import { Icon } from "./icons";

/** The method's name, and a searchable list behind it. */
export function MethodPicker({ methods, value, onChoose }: { methods: { id: MethodId; title: string; summary: string }[]; value: MethodId; onChoose: (id: MethodId) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), input = useRef<HTMLInputElement>(null);
  const id = useId();
  const words = query.trim().toLowerCase();
  const found = methods.filter((m) => `${m.title} ${m.summary} ${m.id.replace("-", " ")}`.toLowerCase().includes(words));
  const active = Math.min(at, found.length - 1);

  const show = () => {
    setQuery("");
    setAt(Math.max(0, methods.findIndex((m) => m.id === value)));
    setOpen(true);
  };
  const hide = () => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };
  const choose = (next: MethodId) => {
    hide();
    if (next !== value) onChoose(next);
  };
  useEffect(() => {
    if (!open) return;
    input.current?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => e.target instanceof Node && !root.current?.contains(e.target) && setOpen(false);
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, id]);

  return (
    <div
      ref={root}
      className="picker"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.stopPropagation();
        hide();
      }}
      onBlur={(e) => {
        const to = e.relatedTarget;
        // Pressing an option hands focus to the page around it. That is not leaving.
        if (open && to instanceof Node && !root.current?.contains(to) && !to.contains(root.current)) setOpen(false);
      }}
    >
      <h1 className="picker-name">{methods.find((m) => m.id === value)!.title}</h1>
      <button ref={button} type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${id}-box` : undefined} onClick={() => (open ? hide() : show())} className="picker-button">
        <Icon name="chevron" className={`size-7 transition-transform [stroke-width:2.200] ${open ? "rotate-180" : ""}`} /> <span>Change method</span>
      </button>
      {open && (
        <div id={`${id}-box`} role="dialog" aria-label="Change method" className="picker-box">
          <div className="relative">
            <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-soft" />
            <input
              ref={input}
              type="text"
              role="combobox"
              aria-label="Search methods"
              aria-expanded="true"
              aria-autocomplete="list"
              aria-controls={`${id}-list`}
              aria-activedescendant={found.length ? `${id}-${active}` : undefined}
              value={query}
              placeholder="Search"
              autoComplete="off"
              onChange={(e) => (setQuery(e.target.value), setAt(0))}
              onKeyDown={(e) => {
                const step = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: found.length - 1 }[e.key];
                if (step !== undefined && found.length) {
                  e.preventDefault();
                  setAt((step + found.length) % found.length);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  if (found[active]) choose(found[active].id);
                }
              }}
              className="min-h-[46px] w-full rounded-full border-[1.5px] border-control bg-surface pr-4 pl-12 placeholder:text-ink-soft"
            />
          </div>
          <ul id={`${id}-list`} role="listbox" aria-label="Methods" onMouseDown={(e) => e.preventDefault()} className="picker-list">
            {found.map((m, i) => (
              <li key={m.id} id={`${id}-${i}`} role="option" aria-selected={m.id === value} data-active={i === active || undefined} onPointerMove={() => setAt(i)} onClick={() => choose(m.id)}>
                <MethodArt id={m.id} className="h-9 w-11 shrink-0" />
                <span className="min-w-0 flex-1 font-semibold">{m.title}</span>
                {m.id === value && <Icon name="check" className="text-action" />}
              </li>
            ))}
          </ul>
          <p role="status" className={found.length ? "sr-only" : "px-3 py-3"}>
            {found.length ? `${found.length} methods` : `Nothing matches “${query}”.`}
          </p>
          <Link href="/birth-controls" className="link-action mx-3 no-underline! hover:underline!">
            See all methods <Icon name="arrow" className="size-4" />
          </Link>
        </div>
      )}
    </div>
  );
}
