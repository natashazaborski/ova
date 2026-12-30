"use client";

import { createContext, Fragment, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { isMethodId, type MethodId } from "@/lib/content/ids";
import type { TermEntry } from "@/lib/content/plain";
import { buildMatcher, type TextPart } from "@/lib/content/terms";
import { runningClock } from "@/lib/explainer/clock";
import { useAsk, useQuiet } from "../ask/ask-provider";
import { Icon } from "../icons";
import { useWide } from "../visual/use-wide";

type Opened = { entry: TermEntry; word: string; trigger: HTMLElement; methodId: MethodId | null };
type TermsApi = {
  mark: (text: string, used?: Set<string>) => TextPart[];
  /** Opens at the word itself. The same word again closes it. */
  toggle: (id: string, word: string, trigger: HTMLElement) => void;
  openId: string | null;
  trigger: HTMLElement | null;
};
const Context = createContext<TermsApi | null>(null);

/** Holds the word list once, for every page. There is only ever one card. */
export function TermsProvider({ entries, children }: { entries: TermEntry[]; children: ReactNode }) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const mark = useMemo(() => buildMatcher(entries.map((e) => ({ id: e.id, names: [e.id, ...e.aliases] }))), [entries]);
  const api = useMemo((): TermsApi => ({
    mark,
    openId: opened?.entry.id ?? null,
    trigger: opened?.trigger ?? null,
    toggle: (id, word, trigger) => {
      const entry = entries.find((e) => e.id === id);
      if (!entry) return;
      // Stops on this exact frame. It stays there until someone plays it again.
      runningClock()?.pause();
      const method = trigger.closest("[data-ask-method]")?.getAttribute("data-ask-method") ?? null;
      setOpened((now) => (now?.trigger === trigger ? null : { entry, word, trigger, methodId: isMethodId(method) ? method : null }));
    },
  }), [mark, entries, opened]);
  return (
    <Context value={entries.length ? api : null}>
      {children}
      {opened && <TermCard key={opened.entry.id} opened={opened} close={() => setOpened(null)} />}
    </Context>
  );
}

export const useTerms = () => {
  const api = useContext(Context), quiet = useQuiet();
  // A shared clinic screen and a printed sheet keep plain words.
  return quiet ? null : api;
};

/** Running text with its science words marked. Everything else is untouched. */
export function Terms({ text }: { text: string }) {
  const api = useTerms();
  const parts = useMemo(() => api?.mark(text) ?? [{ text }], [api, text]);
  return parts.map((p, i) => (p.termId ? <Term key={i} id={p.termId} word={p.text} /> : <Fragment key={i}>{p.text}</Fragment>));
}

/** Long enough to tell a double click from a single one, too short to notice. */
const SETTLE = 230;

/**
 * One marked word. A single click, tap or Enter opens its meaning. A double
 * click asks Ova instead, so a mouse click waits a moment before it acts. It
 * is a span, not a button, so the word can still be selected and copied.
 */
export function Term({ id, word }: { id: string; word: string }) {
  const api = useContext(Context);
  const ref = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!api) return word;
  const toggle = () => ref.current && api.toggle(id, word, ref.current);
  return (
    <span
      ref={ref}
      role="button"
      tabIndex={0}
      data-term={id}
      aria-haspopup="dialog"
      aria-expanded={api.openId === id && api.trigger !== null && api.trigger.getAttribute("data-term") === id}
      onClick={(e) => {
        clearTimeout(timer.current);
        if (e.detail > 1) return;
        // Words being selected by dragging are not being opened.
        if (window.getSelection()?.isCollapsed === false) return;
        const mouse = (e.nativeEvent as PointerEvent).pointerType === "mouse";
        if (mouse) timer.current = setTimeout(toggle, SETTLE);
        else toggle();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        toggle();
      }}
      className="term"
    >
      {word}
    </span>
  );
}

const title = (id: string) => id[0].toUpperCase() + id.slice(1);

/** What is it, what does it do, why it matters here. No links to more words. */
function TermCard({ opened, close }: { opened: Opened; close: () => void }) {
  const { entry, trigger, methodId, word } = opened;
  const wide = useWide();
  const { open, findTerm } = useAsk();
  const box = useRef<HTMLDivElement>(null);
  const [science, setScience] = useState(false);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const here = methodId ? entry.here[methodId] : null;
  const [show] = useState(() => findTerm(entry, methodId));
  const back = () => {
    close();
    trigger.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!wide) return;
    const fit = () => {
      const word = trigger.getBoundingClientRect(), card = box.current?.getBoundingClientRect();
      if (!card) return;
      const below = word.bottom + 10 + card.height < window.innerHeight || word.top < card.height + 80;
      const left = Math.min(document.documentElement.clientWidth - card.width - 16, Math.max(16, word.left - 20));
      setPlace({ left: left + window.scrollX, top: (below ? word.bottom + 10 : word.top - card.height - 10) + window.scrollY });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [trigger, wide, science]);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Node && !box.current?.contains(e.target) && !trigger.contains(e.target)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      back();
    };
    // A page change takes the word away, and its card with it.
    const gone = window.setInterval(() => !trigger.isConnected && close(), 400);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key, true);
    return () => {
      window.clearInterval(gone);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key, true);
    };
  });

  return createPortal(
    <div ref={box} role="dialog" aria-label={title(entry.id)} tabIndex={-1} data-term-card={entry.id} className="term-card" data-place={wide ? "beside" : "sheet"} style={wide ? { left: place?.left ?? 0, top: place?.top ?? 0, visibility: place ? "visible" : "hidden" } : undefined}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="pt-1.5 font-heading text-lg font-bold">{title(entry.id)}</h2>
        <button type="button" aria-label="Close" onClick={back} className="-mt-1 -mr-2 grid size-[44px] shrink-0 place-items-center rounded-full text-ink-soft hover:bg-selected">
          <Icon name="close" />
        </button>
      </div>
      <p>{entry.whatItIs}</p>
      {entry.whatItDoes && <p className="mt-2">{entry.whatItDoes}</p>}
      {here && <p className="mt-2 border-l-[3px] border-action pl-3 font-medium">{here}</p>}
      {science && entry.scientific && <p className="mt-2 text-[0.9375rem] text-ink-soft">{entry.scientific}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-x-5">
        {show && (
          <button type="button" onClick={() => (close(), show())} className="btn btn-primary px-5! py-1.5!">
            <Icon name="target" /> Show me
          </button>
        )}
        <button type="button" onClick={() => (close(), open({ phrase: word, methodId, trigger }))} className="link-action text-[0.9375rem]">
          Ask Ova
        </button>
        {entry.scientific && (
          <button type="button" aria-expanded={science} onClick={() => setScience(!science)} className="link-action text-[0.9375rem]">
            {science ? "Hide the science" : "The science"}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
