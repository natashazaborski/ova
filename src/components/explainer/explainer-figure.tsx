"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { ExplainerContent } from "@/lib/explainer/captions";
import type { ExplainerClock } from "@/lib/explainer/clock";
import { isOpening } from "@/lib/explainer/steps";
import { useQuiet } from "../ask/ask-provider";
import { Icon } from "../icons";
import { Segmented } from "../segmented";
import { Terms } from "../terms/terms";
import { ExplainerCanvas } from "./explainer-canvas";
import { useClockState, useClockTime, type ExplainerPlayer } from "./use-explainer";
import { useNarration } from "./use-narration";
import { useReducedMotion } from "./use-reduced-motion";

const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const SPEEDS = [["0.75", "Slower"], ["1", "Normal"], ["1.25", "Faster"]] as const;

export type FigureProps = {
  player: ExplainerPlayer;
  title?: string;
  isDraft: boolean;
  /** Small words above the title, such as "Example". */
  kicker?: string;
  /** Names over the two halves of a comparison. */
  heads?: [string, string];
  /** Other ways of seeing the same thing, offered under More. */
  pictures?: { label: string; choose: () => void }[];
  /** Takes the place of the moving picture: the flat drawing or the 3D model. */
  still?: ReactNode;
  /** Shows a supporting sentence where it appears in the guide. */
  onFind?: (passageId: string) => void;
  /** A label to point at. */
  lit?: string | null;
  className?: string;
};

/**
 * The one player, used on every page: picture, one caption, one bar. It opens
 * paused and never starts by itself. Anything needed less often is under More.
 */
export function ExplainerFigure({ player, title, isDraft, kicker, heads, pictures = [], still, onFind, lit, className = "" }: FigureProps) {
  const { explainer, clock, act, select } = player;
  const { step, playing, loop, started, rate } = useClockState(player);
  const calm = useReducedMotion();
  const sound = useNarration(player);
  const quiet = useQuiet();
  const [more, setMore] = useState(false);
  const [told, setTold] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const id = useId();
  const last = explainer.steps.length - 1;
  // Room for the longest line, so the bar below never jumps.
  const longest = Math.max(...explainer.text.map((x) => x.caption.length));
  const room = { "--caption": `${Math.ceil(longest / 41) * 1.45 + 1.1}em`, "--caption-wide": `${Math.ceil(longest / 52) * 1.45 + 1.1}em` } as CSSProperties;
  const versions = player.versions.filter((v) => v.level === explainer.level && v.variant && v.methodId === explainer.methodId);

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

  const main = () => {
    if (!calm) return clock.toggle();
    // With less motion, the same button walks through still steps.
    act({ type: "step", to: !started || step === last ? explainer.steps[0].id : "next" });
  };

  return (
    <div role="group" aria-label={title ?? explainer.title} className={`explainer ${className}`} data-explainer={explainer.id} data-step={explainer.steps[step].id} data-playing={playing || undefined} data-ask-method={explainer.pair || explainer.methodId === "cycle" ? undefined : explainer.methodId}>
      <div className="explainer-head">
        <div className="min-w-0">
          {kicker && <p className="text-[0.875rem] leading-tight font-semibold text-action">{kicker}</p>}
          <h2 className="font-heading text-[min(1.1875rem,5.2vw)] leading-tight font-bold">{explainer.pair ? explainer.steps[step].name : (title ?? explainer.title)}</h2>
        </div>
        {!still && (
          <span className="shrink-0 pt-0.5 text-[0.9375rem] font-semibold text-ink-soft tabular-nums">
            <span className="sr-only">Part </span>
            {step + 1} / {last + 1}
          </span>
        )}
      </div>
      {versions.length > 1 && (
        <div className="explainer-kinds px-[16px] pb-2 sm:px-[22px]">
          <Segmented label="Kind" options={versions.map((v) => [v.id, v.variant] as const)} value={explainer.id} onChange={select} />
        </div>
      )}

      {still ?? (
        <>
          <div ref={frame} className="explainer-picture @container">
            {heads && (
              <div className="explainer-heads" aria-hidden="true">
                <span>{heads[0]}</span>
                <span>{heads[1]}</span>
              </div>
            )}
            <div className={`relative w-full ${explainer.pair ? "aspect-[8/5]" : "aspect-[4/3]"}`}>
              <ExplainerCanvas explainer={explainer} clock={clock} lit={lit} />
              {!started && !playing && (
                // The whole picture starts it. The bar below holds the named control.
                <button type="button" tabIndex={-1} aria-hidden="true" onClick={main} className="play-cover">
                  <span className="play-disc">
                    <Icon name={calm ? "arrow" : "play"} className="size-9" />
                  </span>
                </button>
              )}
            </div>
          </div>
          <div className="px-[16px] pb-[14px] sm:px-[22px]">
            <p aria-live={playing ? "off" : "polite"} data-caption className="explainer-caption" style={room}>
              <span>
              <Terms key={`${explainer.id}-${step}`} text={explainer.text[step].caption} />
              </span>
            </p>
            <div className="explainer-bar">
              <button type="button" onClick={main} aria-label={calm ? (started && step < last ? "Next step" : "Show the steps") : playing ? "Pause" : "Play"} className="grid size-[52px] shrink-0 place-items-center rounded-full bg-primary text-white transition-colors hover:bg-primary-hover">
                <Icon name={calm ? "arrow" : playing ? "pause" : "play"} className="size-7" />
              </button>
              <Progress clock={clock} explainer={explainer} step={step} />
              {!quiet && <Sound state={sound.state} toggle={sound.toggle} />}
              <button type="button" aria-expanded={more} aria-controls={`${id}-more`} onClick={() => setMore(!more)} className="grid size-[44px] shrink-0 place-items-center rounded-full text-primary hover:bg-primary/8" aria-label="More options" title="More options">
                <Icon name="more" className="size-6 [stroke-width:3.500]" />
              </button>
            </div>
            {sound.state === "failed" && (
              <p role="status" className="mt-1 text-[0.9375rem] font-medium text-warning">
                The recording didn’t load. The words are above, and the picture still plays.
              </p>
            )}
            {more && (
              <div id={`${id}-more`} role="region" aria-label="More options" className="mt-3 border-t border-primary/12 pt-3">
                <ol className="flex flex-wrap gap-1.5" aria-label="Parts">
                  {explainer.steps.map((s, i) => (
                    <li key={s.id}>
                      <button type="button" aria-current={i === step ? "step" : undefined} onClick={() => act({ type: "step", to: s.id })} className={`min-h-[44px] rounded-full px-3.5 text-[0.9375rem] leading-tight font-medium ${i === step ? "bg-primary text-white" : "bg-surface/80 text-primary hover:bg-surface"}`}>
                        {i + 1}. {s.name}
                      </button>
                    </li>
                  ))}
                </ol>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  {!calm && <Segmented label="Speed" className="max-w-[17rem]" options={SPEEDS} value={String(rate) as "1"} onChange={(v) => clock.setRate(Number(v))} />}
                  {!calm && (
                    <button type="button" aria-pressed={loop} onClick={() => act({ type: "loop", on: !loop })} className="link-action text-[0.9375rem]">
                      <Icon name="loop" /> {loop ? "Stop repeating" : "Repeat"}
                    </button>
                  )}
                  {!calm && (
                    <button type="button" onClick={() => act({ type: "replay" })} className="link-action text-[0.9375rem]">
                      <Icon name="reset" /> Start again
                    </button>
                  )}
                  {pictures.map((p) => (
                    <button key={p.label} type="button" onClick={p.choose} className="link-action text-[0.9375rem]">
                      {p.label}
                    </button>
                  ))}
                  <button type="button" aria-expanded={told} onClick={() => (clock.pause(), setTold(!told))} className="link-action text-[0.9375rem]">
                    {told ? "Hide the transcript" : "Read the transcript"}
                  </button>
                </div>
                {told && <Transcript explainer={explainer} onFind={onFind} quiet={quiet} />}
                <p className="mt-2 text-sm leading-snug text-ink-soft">
                  {explainer.note}
                  {isDraft && " Draft, subject to clinical review."}
                  {!quiet && sound.state === "none" && " Sound is off because this one has no recording yet."}
                </p>
              </div>
            )}
          </div>
        </>
      )}
      <noscript>
        <div className="px-[16px] pb-4 sm:px-[22px]">
          <Transcript explainer={explainer} quiet />
        </div>
      </noscript>
    </div>
  );
}

/** Says plainly when there is no recording, instead of playing something else. */
function Sound({ state, toggle }: { state: ReturnType<typeof useNarration>["state"]; toggle: () => void }) {
  const on = state === "on" || state === "loading";
  const words = state === "none" ? "No sound yet" : on ? "Sound on" : "Sound off";
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={state === "none" ? "Sound, not recorded yet" : "Sound"} title={state === "none" ? "This one hasn’t been recorded yet" : undefined} disabled={state === "none"} onClick={toggle} className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full px-2 text-[0.9375rem] font-medium whitespace-nowrap text-primary enabled:hover:bg-primary/8 disabled:text-ink-soft">
      <Icon name={on ? "sound" : "mute"} className="size-[22px]" /> <span className="explainer-sound">{words}</span>
    </button>
  );
}

function Transcript({ explainer, onFind, quiet }: { explainer: ExplainerContent; onFind?: (passageId: string) => void; quiet: boolean }) {
  return (
    <div data-transcript className="mt-2 rounded-control bg-surface/80 p-4 text-base">
      <p className="text-ink-soft">{explainer.description}</p>
      <ol className="mt-3 space-y-3">
        {explainer.steps.map((s, i) => (
          <li key={s.id}>
            <p className="font-semibold">{s.name}</p>
            <p>{explainer.text[i].caption}</p>
            {explainer.text[i].events.length > 0 && <p className="mt-1 text-[0.9375rem] text-ink-soft">Hormones: {explainer.text[i].events.map(([h, change]) => `${h}: ${change}`).join(". ")}.</p>}
            {explainer.text[i].passages.map((p) => (
              <p key={p.text} className="mt-1 border-l-2 border-action/30 pl-3 text-[0.9375rem] text-ink-soft">
                The full guide says: {p.text}{" "}
                {onFind && p.passageId && (
                  <button type="button" onClick={() => onFind(p.passageId!)} className="link-action min-h-[32px]! text-[0.9375rem]">
                    Find it
                  </button>
                )}
              </p>
            ))}
          </li>
        ))}
      </ol>
      {explainer.references.length > 0 && (
        <p className="mt-3 text-sm text-ink-soft">
          Checked against:{" "}
          {explainer.references.map((r, i) => (
            <span key={r.url}>
              {i > 0 && "; "}
              {/* A link out would leave the visit on a shared device. */}
              {quiet ? `${r.publisher}, ${r.title}` : <a href={r.url} className="underline">{r.publisher}, {r.title}</a>}
            </span>
          ))}
          . This is not a clinical review.
        </p>
      )}
    </div>
  );
}

/** Time so far, one line to drag, and the whole length. */
function Progress({ clock, explainer, step }: { clock: ExplainerClock; explainer: ExplainerContent; step: number }) {
  const { steps, duration } = explainer;
  const now = useClockTime(clock), time = isOpening(now, duration) ? 0 : Math.min(now, duration);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-[10px]">
      <span className="text-[0.875rem] text-ink-soft tabular-nums" aria-hidden="true">{clockText(time)}</span>
      <div className="relative h-[32px] min-w-0 flex-1">
        <div aria-hidden="true" className="absolute inset-x-0 top-1/2 h-[5px] -translate-y-1/2 overflow-hidden rounded-full bg-primary/18">
          <span className="block h-full w-full origin-left bg-action" style={{ transform: `scaleX(${time / duration})` }} />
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
          aria-valuetext={`Part ${step + 1} of ${steps.length}: ${steps[step].name}`}
          className="scrubber absolute inset-0 w-full"
        />
      </div>
      <span className="text-[0.875rem] text-ink-soft tabular-nums" aria-hidden="true">{clockText(duration)}</span>
    </div>
  );
}
