"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CARE_COPY, type CareKind } from "@/lib/ask/care";
import type { Doable } from "@/lib/ask/commands";
import { TOPICS, type AskContext, type AskStatus, type Choice, type Excerpt, type PageAction } from "@/lib/ask/types";
import { runningClock, watchRunning } from "@/lib/explainer/clock";
import { speakable, type Reader } from "@/lib/voice/speech";
import { addQuestion, useVisitQuestions } from "@/lib/client/visit-list";
import { CareLinks } from "../care-links";
import { useReducedMotion } from "../explainer/use-reduced-motion";
import { Icon } from "../icons";
import { Terms } from "../terms/terms";
import { AskComposer, voiceReady } from "./ask-composer";
import type { Exchange, Level, Notice, Shown } from "./ask-provider";
import type { AskPageInfo } from "./ask-types";

type Props = {
  place: "floating" | "sheet";
  /** The words it was opened from. `count` goes up each time it is opened. */
  anchor: { rect: DOMRect | null; keep: boolean; count: number };
  fresh: boolean;
  page: AskPageInfo;
  context: AskContext;
  exchanges: Exchange[];
  draft: string;
  setDraft: (text: string) => void;
  pending: string | null;
  problem: string | null;
  shown: Shown | null;
  status: AskStatus | null;
  local: boolean;
  setLocal: (on: boolean) => void;
  send: (question: string, change?: Partial<AskContext>, agreed?: string | null) => Promise<void>;
  notice: Notice | null;
  level: Level;
  setLevel: (level: Level) => void;
  undoable: number;
  undo: () => void;
  perform: (doable: Doable) => void;
  preview: (text: string) => Doable | null;
  reader: Reader;
  readAloud: () => void;
  setContext: (context: AskContext) => void;
  close: (how?: "close" | "back" | "leave") => void;
  act: (action: PageAction, how: "show" | "play" | "solid") => void;
  source: (excerpt: Excerpt) => boolean;
  can: (action: PageAction) => { play: boolean; /** Playing means leaving the current picture type. */ switches: boolean; solid: boolean; show: boolean };
  clear: () => void;
  widen: () => void;
  choose: (choice: Choice, question: string) => void;
};

/** One question that suits what is being read. It is not sent until tapped. */
function suggestion({ topic, phrase, methodId, on, page }: AskContext): string {
  if (phrase) return "What does this mean?";
  if (!methodId && on.length === 2) return topic === "periods" ? "How do they compare on periods?" : "Which one has hormones?";
  if (page === "anatomy") return "When does ovulation happen?";
  if (!methodId) return "What do ovaries do?";
  if (topic === "periods") return "What happens to my periods?";
  if (topic === "effectiveness") return "How well does it work?";
  if (topic === "sideEffects") return "What are the side effects?";
  if (topic === "eligibility") return "Who should check first?";
  if (topic === "how") return "Why doesn’t the egg come out?";
  return "How does it work?";
}

/** Sits by the words it came from, and off the picture they are about. */
function findSpot(rect: DOMRect | null, height: number, width: number) {
  const view = document.documentElement.clientWidth, side = Math.max(16, (view - 1200) / 2 + 24), top = 74, tall = window.innerHeight;
  const low = (y: number) => Math.max(top, Math.min(y, tall - height - 16));
  const spots = [{ left: view - side - width, top }, { left: side, top }, { left: side, top: low(tall) }, { left: view - side - width, top: low(tall) }];
  if (rect && rect.width) {
    const x = Math.max(16, Math.min(view - width - 16, rect.left - 18));
    if (rect.bottom + 12 + Math.min(height, 300) < tall) spots.unshift({ left: x, top: low(rect.bottom + 12) });
    if (rect.top - 12 - height > top) spots.unshift({ left: x, top: rect.top - 12 - height });
    spots.push({ left: Math.min(view - width - 16, rect.right + 14), top: low(rect.top - 40) });
  }
  const pictures = [...document.querySelectorAll("#main .explainer-picture, #main .stage")].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect());
  const over = (s: { left: number; top: number }, r: DOMRect, pad = 0) => Math.max(0, Math.min(s.left + width, r.right + pad) - Math.max(s.left, r.left - pad)) * Math.max(0, Math.min(s.top + height, r.bottom + pad) - Math.max(s.top, r.top - pad));
  let best = spots[0], least = Infinity;
  for (const [i, s] of spots.entries()) {
    const cost = pictures.reduce((n, r) => n + over(s, r), 0) * 3 + (rect && rect.width ? over(s, rect, 4) * 40 : 0) + i * 500;
    if (cost < least) [best, least] = [s, cost];
  }
  return best;
}

export function AskPanel(props: Props) {
  const { place, anchor, fresh, page, context, exchanges, draft, setDraft, pending, problem, status, local, setLocal, send, close, clear, widen, reader, preview, setContext, notice, perform, undoable, undo, shown } = props;
  const voice = status && voiceReady(status.voice) ? status.voice : "off";
  const input = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const latest = fresh ? null : (exchanges.at(-1) ?? null);
  const earlier = fresh ? exchanges : exchanges.slice(0, -1);
  const titled = page.methods.find((m) => m.id === context.methodId)?.title;
  const known = latest?.reply?.context === context ? latest.reply.about : null;
  const phrase = context.phrase && (context.phrase.length > 42 ? `${context.phrase.slice(0, 40)}…` : context.phrase);
  const subject = phrase ? phrase[0].toUpperCase() + phrase.slice(1) : null;
  const version = context.variant && !context.variant.endsWith(".science") ? ` (${{ copper: "copper IUD" }[context.variant.split(".")[1]] ?? context.variant.split(".")[1]})` : "";
  const label = known || [titled ? titled + version : page.methods.length === 2 && !context.methodId ? page.methods.map((m) => m.title).join(" and ") : null, subject ?? (context.topic && context.topic !== "what" ? TOPICS[context.topic] : null)].filter(Boolean).join(" · ");
  const narrowed = Boolean(context.phrase || context.topic || (context.methodId && context.on.length !== 1));
  const useGroq = Boolean(status?.groq) && !local;

  // Opening puts the cursor in the box, unless that would undo a selection.
  useEffect(() => {
    if (anchor.keep) panel.current?.focus({ preventScroll: true });
    else input.current?.focus({ preventScroll: true });
  }, [place, anchor]);

  const shownDone = Boolean(shown?.done);
  useEffect(() => {
    const box = panel.current;
    if (place !== "floating" || !box) return;
    let spot: { left: number; top: number } | null = null;
    const put = (again: boolean) => {
      if (again || !spot) spot = findSpot(anchor.rect, box.offsetHeight, box.offsetWidth);
      box.style.left = `${spot.left}px`;
      box.style.top = `${Math.max(74, Math.min(spot.top, window.innerHeight - box.offsetHeight - 16))}px`;
    };
    put(true);
    // It grows with an answer. It moves only as far as the window makes it.
    const grow = new ResizeObserver(() => put(false));
    grow.observe(box);
    const wide = () => put(true);
    window.addEventListener("resize", wide);
    return () => {
      grow.disconnect();
      window.removeEventListener("resize", wide);
    };
    // A picture that has just moved into view gets its room back.
  }, [place, anchor, shownDone]);

  // Escape works wherever the focus went, such as after a tapped suggestion.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || panel.current?.contains(document.activeElement) || document.querySelector("[data-term-card], dialog[open]")) return;
      close();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [close]);

  // Phones slide the keyboard over the page. Keep the box, and a picture, above it.
  useEffect(() => {
    const view = window.visualViewport;
    if (place !== "sheet" || !view) return;
    const fit = () => {
      const hidden = Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop));
      panel.current?.style.setProperty("--keyboard", `${hidden > 120 ? hidden : 0}px`);
      panel.current?.style.setProperty("--room", `${Math.round(view.height)}px`);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, [place]);
  // A new answer starts at its top.
  useEffect(() => {
    if (latest) panel.current?.scrollTo({ top: 0 });
  }, [latest]);

  const body = (
    <div
      ref={panel}
      data-ask-panel
      data-place={place}
      role="region"
      aria-label="Ask Ova"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        close();
      }}
      className="ask-panel"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-h-[44px] min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="flex items-center gap-2 font-heading text-base font-bold"><Icon name="bars" className="size-[18px] text-action [stroke-width:2.200]" /> Ask Ova</h2>
          {label && (
            <span data-ask-about className="inline-flex max-w-full items-center rounded-full bg-learn text-[0.9375rem] leading-tight text-primary">
              <span className={`min-w-0 py-1.5 pl-3 ${narrowed ? "" : "pr-3"}`}>{label}</span>
              {narrowed && (
                <button type="button" aria-label={`Stop asking about ${label}`} onClick={widen} className="grid size-[36px] shrink-0 place-items-center rounded-full hover:bg-primary/10">
                  <Icon name="close" className="size-4" />
                </button>
              )}
            </span>
          )}
        </div>
        <button type="button" aria-label="Close Ask Ova" onClick={() => close()} className="-mr-2 grid size-[44px] shrink-0 place-items-center rounded-full text-ink-soft hover:bg-selected">
          <Icon name="close" />
        </button>
      </div>

      <div aria-live="polite" aria-busy={pending !== null}>
        {pending ? (
          <p className="ask-looking py-3 text-ink-soft">Looking…</p>
        ) : (
          latest && <Answer key={latest.id} {...props} exchange={latest} />
        )}
        {notice && !pending && (
          <div data-ask-notice className="my-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control bg-[#e6f1ed] px-4 py-2">
            {notice.text && <p className="min-w-0 font-medium">{notice.text}</p>}
            {notice.options.map((o) => (
              <button key={o.key} type="button" onClick={() => perform(o)} className={`btn px-4! py-1.5! ${notice.options.length === 1 ? "btn-primary" : "btn-quiet bg-surface"}`}>
                {o.label}
              </button>
            ))}
            {undoable > 0 && notice.options.length === 0 && notice.text !== "Undone." && (
              <button type="button" onClick={undo} className={QUIET}>
                Undo
              </button>
            )}
          </div>
        )}
        {problem && (
          <p role="alert" className="my-2 border-l-[3px] border-warning pl-4">
            {problem}
          </p>
        )}
      </div>

      {!latest && !pending && !draft && (
        <button type="button" data-starter onClick={() => {
            void send(suggestion(context));
            input.current?.focus({ preventScroll: true });
          }} className="mt-1 min-h-[44px] w-full rounded-[14px] bg-learn px-4 py-2 text-left leading-tight font-semibold text-primary hover:bg-[#ded6ec]">
          {suggestion(context)}
        </button>
      )}
      <div className="ask-box">
      <AskComposer
        mode={voice}
        reader={reader}
        draft={draft}
        setDraft={setDraft}
        context={context}
        setContext={setContext}
        nameOf={(c) => page.methods.find((m) => m.id === c.methodId)?.title ?? (page.methods.map((m) => m.title).join(" and ") || "This page")}
        placeholder={latest ? "Ask a follow-up" : "Type a question"}
        fallback={context.phrase && !latest ? "What does this mean?" : ""}
        describedBy={`${id}-how`}
        busy={pending !== null}
        onSend={(text, agreed) => void send(text, {}, agreed)}
        preview={preview}
        inputRef={input}
      />
      </div>
        <p id={`${id}-how`} className="mt-1.5 text-[0.8125rem] leading-snug text-ink-soft">
          {useGroq ? "Your question goes to Groq, an AI service, to find the right part of Ova. Leave out names and health details." : "Ova looks this up itself. Nothing is saved or sent to an AI service."}{" "}
          {status?.groq && (
            <button type="button" onClick={() => setLocal(!local)} className="inline-flex min-h-[28px] items-center font-medium text-action underline underline-offset-4">
              {local ? "Use Groq" : "Don’t use AI"}
            </button>
          )}
          {voice === "groq" && " Recordings go to Groq to become text, whichever you choose."}
          {voice === "mock" && " Voice is in practice mode."}
        </p>

      {earlier.length > 0 && !pending && (
        <div className="mt-1 flex flex-wrap items-start justify-between gap-x-4">
            <details className="min-w-0 flex-1">
              <summary className="inline-flex min-h-[44px] items-center text-[0.9375rem] font-medium text-action underline underline-offset-4">Earlier questions ({earlier.length})</summary>
              <ol className="space-y-3 border-l-2 border-rule pb-2 pl-4 text-[0.9375rem]">
                {earlier.map((e) => (
                  <li key={e.id}>
                    <span className="block font-semibold">{e.question}</span>
                    {e.care ? CARE_COPY[e.care].title : (e.reply?.excerpts[0]?.text ?? e.reply?.message)}
                  </li>
                ))}
              </ol>
            </details>
          <button type="button" onClick={clear} className="inline-flex min-h-[44px] items-center text-[0.9375rem] font-medium text-ink-soft underline underline-offset-4 hover:text-primary">
            Clear conversation
          </button>
        </div>
      )}
    </div>
  );
  return createPortal(body, document.body);
}

const QUIET = "inline-flex min-h-[44px] items-center gap-1.5 text-[0.9375rem] font-medium text-action underline underline-offset-4 decoration-1 hover:decoration-2";

function Answer({ exchange, ...props }: Props & { exchange: Exchange }) {
  const { question, reply, care } = exchange;
  const { status, choose, level, setLevel } = props;
  const deep = level === "deep" || (level === null && (reply?.deep ?? false));
  const simpler = level === "plain";
  if (care) return <Care kind={care} question={question} context={props.context} emergency={status?.emergency ?? null} draft={status?.stage === "draft"} />;
  if (!reply) return null;
  const { excerpts } = reply;
  const canSimplify = excerpts.some((e) => e.plain && e.plain !== e.text);
  return (
    <div data-ask-answer={reply.kind} className="ask-answer pt-1 pb-1">
      <p className="text-[0.9375rem] text-ink-soft">{question}</p>
      {reply.message && <p data-ask-say className="mt-1 text-[1.0625rem] font-medium text-primary">{reply.message}</p>}
      {reply.choices.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {reply.choices.map((c) => (
            <button key={c.id} type="button" onClick={() => choose(c, question)} className="btn btn-quiet px-4! py-1.5!">
              {c.label}
            </button>
          ))}
        </div>
      )}
      {excerpts.map((e, i) => (
        <p key={e.passageId} data-ask-say className="mt-1.5 text-[1.0625rem] leading-[1.5]">
          {excerpts.length > 1 && e.who && e.who !== excerpts[i - 1]?.who && <span className="block text-[0.9375rem] font-bold text-action">{e.who}</span>}
          <Terms text={speakable(simpler && e.plain ? e.plain : e.text)} />
        </p>
      ))}
      {simpler && !canSimplify && excerpts.length > 0 && <p className="mt-1 text-[0.9375rem] text-ink-soft">That’s the simplest way Ova can say it.</p>}
      {reply.note && <p data-ask-say className="mt-1 text-[0.9375rem] text-ink-soft">{reply.note}</p>}

      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-0.5">
        <Next {...props} action={reply.action} />
        {canSimplify && !simpler && (
          <button type="button" onClick={() => setLevel("plain")} className={QUIET}>
            Say it more simply
          </button>
        )}
        {reply.links.map((l) => (
          <Link key={l.href} href={l.href} className={QUIET}>
            {l.label}
          </Link>
        ))}
        {excerpts.length > 0 && <ReadAloud reader={props.reader} toggle={props.readAloud} />}
      </div>
      {excerpts.length > 0 && (
        <details open={deep} className="deeper mt-0.5">
          <summary onClick={(e) => (e.preventDefault(), setLevel(deep ? "plain" : "deep"))} className="inline-flex min-h-[36px] items-center text-[0.875rem] font-medium text-ink-soft underline decoration-1 underline-offset-4 hover:text-primary">
            {deep ? "Hide where this comes from" : "Where this comes from"}
          </summary>
          <div data-ask-deeper className="space-y-2 border-l-2 border-action/30 pl-3 text-[0.9375rem]">
            {[...excerpts, ...reply.deeper].filter((e, i, all) => all.findIndex((o) => o.source === e.source) === i).slice(0, 1).map((e) => <Source key={e.passageId} excerpt={e} go={props.source} />)}
            {reply.deeper.map((e) => (
              <p key={e.passageId} data-ask-say={deep || undefined}>
                <span className="text-ink-soft">The full guide says: </span>
                {e.text}
              </p>
            ))}
            <p className="text-sm text-ink-soft">
              {reply.via === "groq" ? "Groq chose the passage. The words are Ova’s." : "The words are Ova’s."}
              {reply.fellBack && " Groq wasn’t available, so Ova looked this up itself."}
            </p>
          </div>
        </details>
      )}
      {reply.fellBack && <p data-fell-back className="text-[0.875rem] text-ink-soft">The AI helper isn’t available right now, so Ova looked this up itself.</p>}
      {excerpts.length > 0 && reply.stage === "draft" && <p data-ask-say className="text-[0.8125rem] font-semibold text-warning">Draft, not clinically reviewed.</p>}
      {reply.stage === null && <CareLinks />}
    </div>
  );
}

function Source({ excerpt, go }: { excerpt: Excerpt; go: (excerpt: Excerpt) => boolean }) {
  return (
    <p className="text-[0.9375rem] leading-snug">
      <Link
        href={excerpt.href}
        data-ask-source={excerpt.passageId}
        onClick={(e) => {
          if (go(excerpt)) e.preventDefault();
        }}
        className="inline-flex min-h-[36px] items-center text-action underline decoration-1 underline-offset-4 hover:decoration-2"
      >
        Source: {excerpt.source}
      </Link>
      {excerpt.references.map((r) => (
        <span key={r.url} className="block pb-1 text-sm text-ink-soft">
          Checked against{" "}
          <a href={r.url} className="underline">
            {r.publisher}, {r.title}
          </a>
          . This is not a clinical review.
        </span>
      ))}
    </p>
  );
}

/** The one useful thing to do next. Nothing plays or leaves the page alone. */
function Next({ action, shown, act, can }: Props & { action: PageAction | null }): ReactNode {
  const calm = useReducedMotion();
  const playing = useSyncExternalStore(watchRunning, () => runningClock() !== null, () => false);
  // Always here while something moves, and it needs no server or model.
  if (playing)
    return (
      <button type="button" onClick={() => runningClock()?.pause()} className="btn btn-primary px-5!">
        <Icon name="stop" /> Stop
      </button>
    );
  if (!action) return null;
  if (action.type === "link")
    return (
      <Link href={action.href} className="btn btn-primary px-5!">
        {action.name} <Icon name="arrow" />
      </Link>
    );
  const able = can(action);
  const onStage = Boolean(shown?.done);
  const solid = able.solid && (
    <button type="button" onClick={() => act(action, "solid")} className={QUIET}>
      Show in 3D
    </button>
  );
  if (action.type === "row")
    return onStage ? null : (
      <button type="button" onClick={() => act(action, "show")} className="btn btn-primary px-5!">
        Go to “{action.name}”
      </button>
    );
  if (action.type === "figure" && (action.stepId || action.id.startsWith("pair:")) && able.play && onStage && !calm)
    return (
      <>
        <button type="button" onClick={() => act(action, "play")} className="btn btn-primary px-5!">
          <Icon name="play" /> {able.switches ? "Play the animation" : "Play this part"}
        </button>
        {solid}
      </>
    );
  return (
    <>
      {!onStage && able.show && (
        <button type="button" onClick={() => act(action, "show")} className="btn btn-primary px-5!">
          <Icon name="target" /> Show me
        </button>
      )}
      {solid}
    </>
  );
}

/** Uses a voice already on this device, and only when asked. */
function ReadAloud({ reader, toggle }: { reader: Reader; toggle: () => void }) {
  const state = useSyncExternalStore(reader.subscribe, () => (reader.voice ? (reader.speaking ? "speaking" : "ready") : "none"), () => "none");
  if (state === "none") return null;
  return (
    <button type="button" onClick={toggle} className={QUIET}>
      <Icon name={state === "speaking" ? "stop" : "sound"} className="size-4" /> {state === "speaking" ? "Stop" : "Read aloud"}
    </button>
  );
}

/** Real help, with no model, no guess and no waiting. */
function Care({ kind, question, context, emergency, draft }: { kind: CareKind; question: string; context: AskContext; emergency: string | null; draft: boolean }) {
  const { title, body } = CARE_COPY[kind];
  const saved = useVisitQuestions().some((q) => q.text === question);
  return (
    <div data-ask-care={kind} role={kind === "urgent" ? "alert" : undefined} className={`my-2 border-l-[3px] pl-4 ${kind === "personal" ? "border-action" : "border-warning"}`}>
      <p className="text-[1.1875rem] leading-[1.25] font-bold text-primary">{title}</p>
      <p className="mt-1">{body}</p>
      <div className="flex flex-wrap items-center gap-x-6">
        {kind === "urgent" && (
          <a href="tel:911" className="btn mt-1 bg-warning text-white">
            Call 911
          </a>
        )}
        <CareLinks />
      </div>
      {kind === "soon" && (
        <Link href="/birth-controls/emergency" className="btn btn-primary mt-1">
          Emergency contraception guide <Icon name="arrow" />
        </Link>
      )}
      {kind === "urgent" && emergency && (
        <p className="mt-2 text-[0.9375rem]">
          {emergency} {draft && <span className="font-semibold text-warning">Draft, not clinically reviewed.</span>}
        </p>
      )}
      {kind === "personal" && (
        <div className="flex flex-wrap items-center gap-x-5">
          <button type="button" disabled={saved} onClick={() => addQuestion(question)} className="btn btn-primary mt-1 disabled:opacity-70">
            <Icon name={saved ? "check" : "plus"} /> {saved ? "Saved for your visit" : "Save this for a visit"}
          </button>
          {saved && (
            <Link href="/appointment" className={QUIET}>
              See your list
            </Link>
          )}
          {context.methodId && (
            <Link href={`/birth-controls/${context.methodId}#${context.methodId}-check`} className={QUIET}>
              Who should check first
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
