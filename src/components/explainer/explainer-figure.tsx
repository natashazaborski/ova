"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { ExplainerContent } from "@/lib/explainer/captions";
import type { ExplainerClock } from "@/lib/explainer/clock";
import { Icon } from "../icons";
import { ExplainerCanvas } from "./explainer-canvas";
import { useClockState, useClockTime, type ExplainerPlayer } from "./use-explainer";
import { useReducedMotion } from "./use-reduced-motion";

/**
 * The shared player: picture, one caption, steps, scrubber and controls.
 * It opens paused, and never starts by itself.
 */
export function ExplainerFigure({
  player,
  title,
  isDraft,
  deeper = "passages",
  versions = true,
  width = "",
  onFind,
  children,
}: {
  player: ExplainerPlayer;
  title: string;
  isDraft: boolean;
  deeper?: "passages" | "hormones";
  versions?: boolean;
  /** Limits the picture's width so everything fits on one screen. */
  width?: string;
  /** Shows a supporting sentence where it appears in the guide. */
  onFind?: (passageId: string) => void;
  children?: ReactNode;
}) {
  const { explainer, clock, act, select } = player;
  const { step, playing, loop, started } = useClockState(player);
  const calm = useReducedMotion();
  const [open, setOpen] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const words = explainer.text[step];
  const seconds = Math.round(explainer.duration);

  // Out of sight means paused. It stays paused until someone plays it again.
  useEffect(() => {
    if (!frame.current) return;
    const watcher = new IntersectionObserver(([entry]) => !entry.isIntersecting && clock.pause(), { threshold: 0.15 });
    watcher.observe(frame.current);
    return () => watcher.disconnect();
  }, [clock]);
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    // Lets browser tests seek without guessing at pixels.
    (window as { ovaExplainer?: unknown }).ovaExplainer = clock;
  }, [clock]);

  const showMore = (on: boolean) => {
    clock.pause();
    setOpen(on);
    requestAnimationFrame(() => (on ? panel.current : more.current)?.focus({ preventScroll: true }));
  };

  return (
    <div role="group" aria-label={`${title}, animated explanation`} className="explainer flex w-full flex-col items-center" data-explainer={explainer.id} data-step={explainer.steps[step].id} data-playing={playing || undefined}>
      {versions && player.versions.length > 1 && (
        <div role="group" aria-label="Version" className="mb-2 flex flex-wrap justify-center gap-1.5">
          {player.versions.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={v.id === explainer.id}
              onClick={() => {
                setOpen(false);
                select(v.id);
              }}
              className={`min-h-[44px] rounded-full border-[1.5px] px-4 text-[0.9375rem] leading-tight font-semibold transition-colors ${v.id === explainer.id ? "border-primary bg-primary text-white" : "border-control text-primary hover:bg-selected"}`}
            >
              {v.variant}
            </button>
          ))}
        </div>
      )}

      <div ref={frame} className={`@container relative aspect-[4/3] w-full overflow-hidden rounded-card bg-[#f8f2ec] ${width}`}>
        <ExplainerCanvas explainer={explainer} clock={clock} />
        {!started && !playing && (
          <button type="button" onClick={() => (calm ? act({ type: "step", to: explainer.steps[0].id }) : clock.play())} className="play-cover group">
            <span className="btn btn-primary shadow-panel group-hover:bg-primary-hover">
              <Icon name={calm ? "arrow" : "play"} /> {calm ? "Show the steps" : "Play explanation"}
              {!calm && <span className="font-normal opacity-85">{seconds} seconds</span>}
            </span>
          </button>
        )}
        {open && (
          <div ref={panel} tabIndex={-1} role="region" aria-label="More about this step" onKeyDown={(e) => e.key === "Escape" && showMore(false)} className="absolute inset-0 z-10 overflow-y-auto bg-surface p-4 text-left outline-none sm:p-6">
            <Details step={explainer.steps[step].name} words={words} explainer={explainer} deeper={deeper} onFind={onFind && ((passage) => (setOpen(false), onFind(passage)))} />
            <button type="button" onClick={() => showMore(false)} className="btn btn-primary mt-4">
              <Icon name="back" /> Back to the animation
            </button>
          </div>
        )}
      </div>

      <div className={`w-full ${width}`}>
        <p aria-live={playing ? "off" : "polite"} className="mt-3 min-h-[3.1em] text-center text-[1.0625rem] leading-[1.5] text-pretty">
          {words.caption}
        </p>
        <Scrubber clock={clock} explainer={explainer} step={step} onStep={(to) => act({ type: "step", to })} />
        <div className="mt-1 flex flex-wrap items-center justify-center gap-x-0.5">
          <Control icon="previous" label="Previous step" disabled={step === 0} onClick={() => act({ type: "step", to: "previous" })} />
          <button type="button" onClick={clock.toggle} aria-label={playing ? "Pause" : "Play"} className="mx-1 grid size-[48px] place-items-center rounded-full bg-primary text-white transition-colors hover:bg-primary-hover">
            <Icon name={playing ? "pause" : "play"} className="size-6" />
          </button>
          <Control icon="next" label="Next step" disabled={step === explainer.steps.length - 1} onClick={() => act({ type: "step", to: "next" })} />
          <Control icon="reset" label="Replay" onClick={() => act({ type: "replay" })} />
          <Control icon="loop" label="Loop" pressed={loop} onClick={() => act({ type: "loop", on: !loop })} />
          <button ref={more} type="button" aria-expanded={open} onClick={() => showMore(!open)} className="link-action ml-2 text-[0.9375rem]">
            Go deeper
          </button>
        </div>
        {children}
        <p className="mt-1 text-center text-sm leading-snug text-ink-soft">
          {explainer.note}
          {isDraft && " Draft, subject to clinical review."}
        </p>
        <details className="mt-1 text-center">
          <summary className="inline-flex min-h-[44px] items-center text-[0.9375rem] font-medium text-action underline underline-offset-4">Read it as text</summary>
          <Transcript explainer={explainer} id={id} />
        </details>
        <noscript>
          <Transcript explainer={explainer} id={`${id}-plain`} />
        </noscript>
      </div>
    </div>
  );
}

function Transcript({ explainer, id }: { explainer: ExplainerContent; id: string }) {
  return (
    <div id={id} className="pb-2 text-left text-base">
      <p>{explainer.description}</p>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5">
        {explainer.steps.map((s, i) => (
          <li key={s.id}>
            <span className="font-semibold">{s.name}.</span> {explainer.text[i].caption}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Details({ step, words, explainer, deeper, onFind }: { step: string; words: ExplainerContent["text"][number]; explainer: ExplainerContent; deeper: "passages" | "hormones"; onFind?: (passageId: string) => void }) {
  const [term, setTerm] = useState<string | null>(null);
  const chosen = explainer.terms.find((t) => t.term === term);
  return (
    <>
      <h3 className="text-lg font-semibold">{step}</h3>
      {deeper === "hormones" && words.events.length > 0 && (
        <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {words.events.map(([hormone, change]) => (
            <div key={hormone} className="border-l-[3px] border-action pl-3">
              <dt className="text-[0.9375rem] text-ink-soft">{hormone}</dt>
              <dd className="font-semibold text-primary">{change}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-3 text-[0.9375rem] font-semibold text-action">What the guide says</p>
      {words.passages.map((p) => (
        <p key={p.text} className="mt-1">
          {p.text}{" "}
          {onFind && p.passageId && (
            <button type="button" onClick={() => onFind(p.passageId!)} className="link-action text-[0.9375rem]">
              Find it in the text
            </button>
          )}
        </p>
      ))}
      {explainer.terms.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {explainer.terms.map((t) => (
            <button key={t.term} type="button" aria-pressed={t.term === term} onClick={() => setTerm(t.term === term ? null : t.term)} className={`min-h-[44px] rounded-full px-4 text-[0.9375rem] font-medium ${t.term === term ? "bg-action text-white" : "bg-learn text-primary"}`}>
              {t.term}
            </button>
          ))}
        </div>
      )}
      {chosen && (
        <p role="note" className="definition">
          {chosen.simple} <span className="block text-[0.9375rem] text-ink-soft">{chosen.scientific}</span>
        </p>
      )}
      <p className="mt-3 text-sm text-ink-soft">
        Checked against:{" "}
        {explainer.references.map((r, i) => (
          <span key={r.url}>
            {i > 0 && "; "}
            <a href={r.url} className="underline">
              {r.publisher}, {r.title}
            </a>
          </span>
        ))}
        . This is not a clinical review.
      </p>
    </>
  );
}

function Control({ icon, label, onClick, disabled, pressed }: { icon: Parameters<typeof Icon>[0]["name"]; label: string; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick} className={`grid size-[44px] place-items-center rounded-full transition-colors disabled:opacity-35 ${pressed ? "bg-selected text-action" : "text-primary enabled:hover:bg-selected"}`}>
      <Icon name={icon} />
    </button>
  );
}

/** One line of progress with the steps named along it. Drag it, or pick a step. */
function Scrubber({ clock, explainer, step, onStep }: { clock: ExplainerClock; explainer: ExplainerContent; step: number; onStep: (id: string) => void }) {
  const time = Math.min(useClockTime(clock), explainer.duration);
  const { steps, duration } = explainer;
  return (
    <div className="mt-1">
      <div className="relative h-[28px]">
        <div aria-hidden="true" className="absolute inset-x-0 top-1/2 flex h-[5px] -translate-y-1/2 gap-[3px]">
          {steps.map((s) => (
            <span key={s.id} className="relative overflow-hidden rounded-full bg-primary/15" style={{ flexGrow: s.end - s.start }}>
              <span className="absolute inset-y-0 left-0 w-full origin-left bg-action" style={{ transform: `scaleX(${Math.min(1, Math.max(0, (time - s.start) / (s.end - s.start)))})` }} />
            </span>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={duration}
          step={0.1}
          value={Math.round(time * 10) / 10}
          onPointerDown={() => clock.pause()}
          onChange={(e) => {
            clock.pause();
            clock.seek(Number(e.target.value));
          }}
          aria-label="Position in the explanation"
          aria-valuetext={`Step ${step + 1} of ${steps.length}: ${steps[step].name}`}
          className="scrubber absolute inset-0 w-full"
        />
      </div>
      <ol className="flex gap-[3px]">
        {steps.map((s, i) => (
          <li key={s.id} className="min-w-0 flex-1">
            <button
              type="button"
              aria-current={i === step ? "step" : undefined}
              onClick={() => onStep(s.id)}
              className={`min-h-[44px] w-full rounded-[10px] px-1 py-1 text-center text-[min(0.9375rem,4vw)] leading-[1.2] transition-colors ${i === step ? "font-semibold text-primary" : "text-ink-soft hover:text-primary"}`}
            >
              {s.name}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
