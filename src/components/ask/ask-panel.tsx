"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CARE_COPY, type CareKind } from "@/lib/ask/care";
import type { Doable } from "@/lib/ask/commands";
import { TOPICS, type AskContext, type AskStatus, type Choice, type Excerpt, type PageAction } from "@/lib/ask/types";
import { runningClock, watchRunning } from "@/lib/explainer/clock";
import type { Reader } from "@/lib/voice/speech";
import { addQuestion, useVisitQuestions } from "@/lib/client/visit-list";
import { CareLinks } from "../care-links";
import { useReducedMotion } from "../explainer/use-reduced-motion";
import { Icon } from "../icons";
import { AskComposer, voiceReady } from "./ask-composer";
import type { Exchange, Level, Notice, Shown } from "./ask-provider";
import type { AskPageInfo } from "./ask-types";

type Props = {
  place: "inline" | "floating" | "sheet";
  mount: HTMLElement;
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

/** Plain questions that suit what is being read. None is sent until tapped. */
function starters({ topic, phrase, methodId, on, page }: AskContext): string[] {
  if (phrase) return ["What does this mean?"];
  if (!methodId && on.length === 2) return topic && topic !== "how" ? ["How do they compare on this?"] : ["Which one has hormones?", "How do they compare on periods?"];
  if (page === "anatomy") return ["When does ovulation happen?", "What is the uterine lining?"];
  if (!methodId) return ["What is ovulation?", "How does the copper IUD work?"];
  if (topic === "periods") return ["What happens to periods?", "Does it stop ovulation?"];
  if (topic === "effectiveness") return ["How effective is it?"];
  if (topic === "sideEffects") return ["What are the side effects?", "Why do they happen?"];
  if (topic === "eligibility") return ["Who should check first?"];
  if (topic === "what" || topic === "benefits") return ["How does it work?", "How long does it last?"];
  return ["How does it get into my body?", "Does it stop ovulation?"];
}

export function AskPanel(props: Props) {
  const { place, mount, page, context, exchanges, draft, setDraft, pending, problem, status, local, setLocal, send, close, clear, widen, reader, preview, setContext, notice, perform, undoable, undo } = props;
  const voice = status && voiceReady(status.voice) ? status.voice : "off";
  const input = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const id = useId();
  const latest = exchanges.at(-1) ?? null;
  const earlier = exchanges.slice(0, -1);
  const titled = page.methods.find((m) => m.id === context.methodId)?.title;
  const known = latest?.reply?.context === context ? latest.reply.about : null;
  const subject = context.phrase ? `“${context.phrase.length > 42 ? `${context.phrase.slice(0, 40)}…` : context.phrase}”` : null;
  const version = context.variant ? ` (${{ copper: "copper IUD" }[context.variant.split(".")[1]] ?? context.variant.split(".")[1]})` : "";
  const label = known ?? [subject, titled ? titled + version : page.methods.length === 2 && !context.methodId ? page.methods.map((m) => m.title).join(" and ") : null, context.topic && TOPICS[context.topic]].filter(Boolean).join(" · ");
  const narrowed = Boolean(context.phrase || context.topic || (context.methodId && context.on.length !== 1));
  const useGroq = Boolean(status?.groq) && !local;

  // Opening puts the cursor in the box without moving the page more than needed.
  useEffect(() => {
    input.current?.focus({ preventScroll: true });
    if (place === "inline") requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "nearest", behavior: "instant" }));
  }, [place, context.phrase]);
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
  // A new answer starts at its top, and stays on screen.
  useEffect(() => {
    if (!latest) return;
    if (place !== "inline") panel.current?.scrollTo({ top: 0 });
    else requestAnimationFrame(() => {
      const box = panel.current?.getBoundingClientRect();
      if (box && box.bottom > window.innerHeight) window.scrollBy({ top: Math.min(box.bottom - window.innerHeight + 16, box.top - 130), behavior: "instant" });
    });
  }, [latest, place]);

  const body = (
    <div
      ref={panel}
      data-ask-panel
      data-place={place}
      role="region"
      aria-label="Ask Ova"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        close();
      }}
      className="ask-panel"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-h-[44px] min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="font-heading text-base font-semibold">Ask Ova</h2>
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

      <div ref={answer} aria-live="polite" aria-busy={pending !== null}>
        {pending ? (
          <p className="ask-looking py-3 text-ink-soft">{useGroq ? "Finding the right passage…" : "Looking in the library…"}</p>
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

      <div className="ask-box">
      <AskComposer
        mode={voice}
        reader={reader}
        draft={draft}
        setDraft={setDraft}
        context={context}
        setContext={setContext}
        nameOf={(c) => page.methods.find((m) => m.id === c.methodId)?.title ?? (page.methods.map((m) => m.title).join(" and ") || "This page")}
        placeholder={latest ? "Ask a follow-up" : context.phrase ? "What does this mean?" : "Type a question"}
        fallback={context.phrase && !latest ? "What does this mean?" : ""}
        describedBy={`${id}-how`}
        busy={pending !== null}
        onSend={(text, agreed) => void send(text, {}, agreed)}
        preview={preview}
        inputRef={input}
      />
      </div>
        {!latest && !pending && !draft && (
          <div data-starters className="mt-2 flex flex-wrap gap-2">
            {starters(context).map((q) => (
              <button key={q} type="button" onClick={() => void send(q)} className="min-h-[44px] rounded-full border-[1.5px] border-action/45 px-4 py-1.5 text-left text-[0.9375rem] leading-tight font-medium text-action hover:border-action hover:bg-action/8">
                {q}
              </button>
            ))}
          </div>
        )}
        <p id={`${id}-how`} className="mt-1.5 text-sm leading-snug text-ink-soft">
          {useGroq ? "Your question goes to Groq, an outside AI service, to find the right passage. Leave out names and health details." : "Typed questions are searched by Ova only, never sent to an AI service. Nothing is saved."}{" "}
          {status?.groq && (
            <button type="button" onClick={() => setLocal(!local)} className="inline-flex min-h-[32px] items-center font-medium text-action underline underline-offset-4">
              {local ? "Use Groq" : "Search Ova only"}
            </button>
          )}
          {voice === "groq" && " Recordings go to Groq to become text, whichever you choose."}
          {voice === "mock" && " Voice is in practice mode."}
        </p>

      {(earlier.length > 0 || latest) && !pending && (
        <div className="mt-1 flex flex-wrap items-start justify-between gap-x-4">
          {earlier.length > 0 ? (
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
          ) : (
            <span />
          )}
          <button type="button" onClick={clear} className="inline-flex min-h-[44px] items-center text-[0.9375rem] font-medium text-ink-soft underline underline-offset-4 hover:text-primary">
            Clear conversation
          </button>
        </div>
      )}
    </div>
  );
  return createPortal(body, mount);
}

const QUIET = "inline-flex min-h-[44px] items-center gap-1.5 text-[0.9375rem] font-medium text-action underline underline-offset-4 decoration-1 hover:decoration-2";

function Answer({ exchange, ...props }: Props & { exchange: Exchange }) {
  const { question, reply, care } = exchange;
  const { status, close, page, choose, level, setLevel, undoable, undo, notice } = props;
  const deep = level === "deep" || (level === null && (reply?.deep ?? false));
  const plain = level === "plain";
  if (care) return <Care kind={care} question={question} context={props.context} emergency={status?.emergency ?? null} draft={status?.stage === "draft"} />;
  if (!reply) return null;
  const long = (text: string) => text.length > 170;
  return (
    <div data-ask-answer={reply.kind} className="ask-answer pt-1 pb-2">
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
      {reply.excerpts.length > 0 && (
        <div className={reply.excerpts.length > 1 ? "space-y-3" : ""}>
          {reply.excerpts.map((e, i) => (
            <div key={e.passageId} className="mt-1">
              <p data-ask-say className={long(e.text) || reply.excerpts.length > 2 ? "text-[1.0625rem] leading-[1.55]" : "font-display text-[min(1.5rem,7vw)] leading-[1.22] text-primary"}>{plain && e.plain ? e.plain : e.text}</p>
              {plain && <p className="text-[0.9375rem] text-ink-soft">{e.plain ? "In the animation’s plainer words." : "This is already the plainest wording in Ova’s library."}</p>}
              {/* One source line for a run of lines from the same place. */}
              {reply.excerpts[i + 1]?.source !== e.source && <Source excerpt={e} go={props.source} />}
            </div>
          ))}
        </div>
      )}
      {reply.note && <p data-ask-say className="mt-1 text-[0.9375rem] text-ink-soft">{reply.note}</p>}

      <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1">
        <Next {...props} action={reply.action} />
        {reply.deeper.length > 0 && (
          <button type="button" aria-expanded={deep} onClick={() => setLevel(deep ? "plain" : "deep")} className={QUIET}>
            {deep ? "Show less" : "Go deeper"}
          </button>
        )}
        {reply.links.map((l) => (
          <Link key={l.href} href={l.href} className={QUIET}>
            {l.label}
          </Link>
        ))}
        {reply.excerpts.length > 0 && <ReadAloud reader={props.reader} toggle={props.readAloud} />}
        {undoable > 0 && !notice && (
          <button type="button" onClick={undo} className={QUIET}>
            Undo
          </button>
        )}
        {page.kind !== "other" && (
          <button type="button" onClick={() => close("back")} className={QUIET}>
            <Icon name="back" className="size-4" /> {page.back}
          </button>
        )}
      </div>
      {deep && (
        <div data-ask-deeper className="mt-1 space-y-2.5 border-l-2 border-action/30 pl-4">
          {reply.deeper.map((e, i) => (
            <div key={e.passageId}>
              <p data-ask-say>{e.text}</p>
              {reply.deeper[i + 1]?.source !== e.source && <Source excerpt={e} go={props.source} />}
            </div>
          ))}
        </div>
      )}
      <p className="mt-1.5 text-sm text-ink-soft">
        {reply.fellBack ? "Groq didn’t have a usable answer, so this is Ova’s own search. " : ""}
        {reply.excerpts.length > 0 && (reply.via === "groq" ? "From Ova’s library. Groq chose the passage. " : "From Ova’s library. ")}
        {reply.excerpts.length > 0 && reply.stage === "draft" && <span data-ask-say className="font-semibold text-warning">Draft, not clinically reviewed.</span>}
      </p>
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
  if (action.type === "figure" && action.stepId && able.play && onStage && !calm)
    return (
      <>
        <button type="button" onClick={() => act(action, "play")} className="btn btn-primary px-5!">
          <Icon name="play" /> {able.switches ? "Play the animation" : "Play this step"}
        </button>
        {solid}
      </>
    );
  return (
    <>
      {!onStage && able.show && (
        <button type="button" onClick={() => act(action, "show")} className="btn btn-primary px-5!">
          <Icon name="target" /> {action.type === "part" ? `Show the ${action.name.toLowerCase()}` : "Show this step"}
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
      <Icon name={state === "speaking" ? "stop" : "sound"} className="size-4" /> {state === "speaking" ? "Stop speaking" : "Read aloud"}
    </button>
  );
}

/** Real help, with no model, no guess and no waiting. */
function Care({ kind, question, context, emergency, draft }: { kind: CareKind; question: string; context: AskContext; emergency: string | null; draft: boolean }) {
  const { title, body } = CARE_COPY[kind];
  const saved = useVisitQuestions().some((q) => q.text === question);
  return (
    <div data-ask-care={kind} role={kind === "urgent" ? "alert" : undefined} className={`my-2 border-l-[3px] pl-4 ${kind === "personal" ? "border-action" : "border-warning"}`}>
      <p className="font-display text-[min(1.5rem,7vw)] leading-[1.2] text-primary">{title}</p>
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
