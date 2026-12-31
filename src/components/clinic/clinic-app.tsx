"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { clinic, tellOtherTabs, whenOtherTabsEnd, type ClinicView } from "@/lib/client/clinic";
import type { Effects } from "@/lib/content/effectiveness";
import type { MethodId } from "@/lib/content/ids";
import type { Library } from "@/lib/content/schema";
import { getMethod, getSharedGuidance } from "@/lib/content/selectors";
import type { PlainGuides } from "@/lib/handoff/take-home";
import type { ExplainerContent } from "@/lib/explainer/captions";
import { AskQuiet, useAsk } from "../ask/ask-provider";
import { DraftBadge } from "../content-status";
import { Icon } from "../icons";
import { ClinicCompare } from "./clinic-compare";
import { ClinicShow, useStage } from "./clinic-show";
import { ClinicStart } from "./clinic-start";
import { ClinicTakeHome } from "./clinic-take-home";
import { useIdle } from "./use-idle";

export type ClinicProps = { library: Library; stage: "draft" | "reviewed"; explainers: ExplainerContent[]; plain: PlainGuides | null; effects: Effects; minutes: number };

/** The whole visit. One address, one canvas, nothing written down. */
export function ClinicApp(props: ClinicProps) {
  const state = useSyncExternalStore(clinic.subscribe, clinic.get, clinic.getServer);
  const { wipe } = useAsk();
  const title = useRef<HTMLHeadingElement>(null);

  /** Clears this tab. Used by every way a visit can end. */
  const clear = useCallback(() => {
    clinic.end();
    wipe();
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [wipe]);
  const end = useCallback(() => {
    clear();
    tellOtherTabs();
  }, [clear]);

  // Fresh on the way in, and nothing kept on the way out. Next holds hidden
  // pages in memory and browsers hold whole tabs, so both are covered.
  const leaving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    clearTimeout(leaving.current);
    // A quick tap can start a visit before this runs. It must not be undone,
    // and leaving always clears, so only other leftovers can be here.
    clinic.tidy();
    wipe();
    const restored = (e: PageTransitionEvent) => e.persisted && clear();
    window.addEventListener("pagehide", clear);
    window.addEventListener("pageshow", restored);
    const stop = whenOtherTabsEnd(clear);
    return () => {
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("pageshow", restored);
      stop();
      // Development mounts everything twice. Only a real exit gets this far.
      leaving.current = setTimeout(clear, 0);
    };
  }, [clear, wipe]);
  // After a visit ends, the next person starts at the top.
  const session = useRef(state.session);
  useEffect(() => {
    if (session.current === state.session) return;
    session.current = state.session;
    title.current?.focus({ preventScroll: true });
  }, [state.session]);

  const { left, keep } = useIdle(props.minutes, state.view !== "start", clear);

  return (
    <AskQuiet>
      <div data-bare data-clinic={state.view} className="clinic">
        <Bar {...props} view={state.view} onEnd={end} />
        <div key={`${state.session}-${state.ids.join()}`}>
          {state.view === "start" ? <ClinicStart {...props} titleRef={title} /> : <Visit {...props} ids={state.ids} view={state.view} />}
        </div>
        {left !== null && <IdleWarning left={left} onKeep={keep} onEnd={end} />}
        <p className="clinic-print-note">Clinic mode does not print. Open Take-home guide and use its Print button.</p>
      </div>
    </AskQuiet>
  );
}

/** Holds the figure's place while the clinician moves between the three views. */
function Visit({ library, stage: release, explainers, plain, effects, ids, view }: ClinicProps & { ids: MethodId[]; view: ClinicView }) {
  const stage = useStage(library, explainers, ids, release === "draft");
  const top = useRef<HTMLDivElement>(null);
  const was = useRef(view);
  useEffect(() => {
    if (was.current === view) return;
    was.current = view;
    stage.player?.clock.pause();
    window.scrollTo({ top: 0, behavior: "instant" });
    top.current?.focus({ preventScroll: true });
  }, [view, stage]);
  const names = ids.map((id) => getMethod(library, id)!.displayDraft.title).join(" and ");
  return (
    <div ref={top} tabIndex={-1} role="group" aria-label={names} className="outline-none">
      {view === "show" && <ClinicShow stage={stage} plain={plain} effects={effects} isDraft={release === "draft"} />}
      {view === "compare" && <ClinicCompare library={library} effects={effects} ids={ids} />}
      {view === "take-home" && <ClinicTakeHome library={library} effects={effects} ids={ids} plain={plain} />}
    </div>
  );
}

const TABS: [ClinicView, string, string][] = [
  ["show", "Show how it works", "How it works"],
  ["compare", "Compare", "Compare"],
  ["take-home", "Take-home guide", "Take home"],
];

function Bar({ library, stage, view, onEnd }: ClinicProps & { view: ClinicView; onEnd: () => void }) {
  const [help, setHelp] = useState(false);
  const started = view !== "start";
  const bar = useRef<HTMLDivElement>(null);
  // The bar grows with larger text, and headings below it stick to its edge.
  useEffect(() => {
    const element = bar.current;
    if (!element) return;
    const watcher = new ResizeObserver(() => element.parentElement?.style.setProperty("--clinic-bar", `${element.offsetHeight}px`));
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);
  return (
    <div ref={bar} className="clinic-bar" data-print="hide">
      <div className="clinic-bar-row">
        <p className="clinic-brand font-display text-[28px] leading-none whitespace-nowrap text-primary">
          Ova <span className="font-sans text-[15px] font-semibold text-ink-soft">Clinic</span>
        </p>
        {started && (
          <div role="group" aria-label="Views" className="clinic-tabs">
            {TABS.map(([id, long, short]) => (
              <button key={id} type="button" aria-pressed={view === id} aria-label={long} onClick={() => clinic.show(id)}>
                <span className="clinic-long">{long}</span>
                <span className="clinic-short">{short}</span>
              </button>
            ))}
          </div>
        )}
        <div className="clinic-end">
          <button type="button" aria-expanded={help} aria-controls="clinic-help" aria-label="When to get help" onClick={() => setHelp((h) => !h)} className="clinic-quiet">
            <Icon name="alert" /> <span className="clinic-long">Get help</span>
          </button>
          {started ? (
            <button type="button" onClick={() => (setHelp(false), onEnd())} className="clinic-stop">
              End session
            </button>
          ) : (
            // A full load, so nothing from here goes with them.
            // eslint-disable-next-line @next/next/no-html-link-for-pages -- see above
            <a href="/" className="clinic-quiet">
              Exit<span className="clinic-long"> clinic mode</span>
            </a>
          )}
        </div>
      </div>
      {stage === "draft" && (
        <p className="clinic-draft">
          <span className="sr-only">Notice: </span>Draft for demonstration. Not clinically reviewed.
        </p>
      )}
      <section id="clinic-help" hidden={!help} aria-label="When to get help" className="clinic-help">
        <p className="font-medium">{getSharedGuidance(library, "emergency")}</p>
        <DraftBadge stage={stage} />
        <p className="mt-2">
          <span className="font-semibold">In Ontario:</span> call <a href="tel:911" className="link-action min-h-0!">911</a> in an emergency, or <a href="tel:811" className="link-action min-h-0!">811</a> for Health811.
        </p>
      </section>
    </div>
  );
}

function IdleWarning({ left, onKeep, onEnd }: { left: number; onKeep: () => void; onEnd: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const box = dialog.current;
    box?.showModal();
    return () => box?.close();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="idle-title" aria-describedby="idle-text" onCancel={(e) => (e.preventDefault(), onKeep())} className="clinic-dialog">
      <h2 id="idle-title" className="title-section">
        Still presenting?
      </h2>
      {/* Read once when the box opens. The number changes silently. */}
      <p id="idle-text" className="mt-2">
        This visit will end and clear itself soon, because nobody has touched the screen.
      </p>
      <p aria-hidden="true" className="mt-2 font-display text-5xl text-primary tabular-nums">
        {left}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" autoFocus onClick={onKeep} className="btn btn-primary">
          Keep presenting
        </button>
        <button type="button" onClick={onEnd} className="btn btn-quiet">
          End session now
        </button>
      </div>
    </dialog>
  );
}
