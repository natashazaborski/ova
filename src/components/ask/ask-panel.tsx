"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CARE_COPY, type CareKind } from "@/lib/ask/care";
import type { Doable } from "@/lib/ask/commands";
import { type AskContext, type AskStatus, type Choice, type Excerpt, type PageAction } from "@/lib/ask/types";
import { runningClock, watchRunning } from "@/lib/explainer/clock";
import { speakable, type Reader } from "@/lib/voice/speech";
import { addQuestion, useVisitQuestions } from "@/lib/client/visit-list";
import { CareLinks } from "../care-links";
import { useReducedMotion } from "../explainer/use-reduced-motion";
import { Icon } from "../icons";
import { Terms } from "../terms/terms";
import { AskComposer, voiceReady } from "./ask-composer";
import type { Exchange, Held, Level, Notice, Shown } from "./ask-provider";
import type { AskPageInfo } from "./ask-types";

type Props = {
  place: "floating" | "sheet";
  /** The words it was opened from. `count` goes up each time it is opened. */
  anchor: { rect: DOMRect | null; keep: boolean; count: number };
  page: AskPageInfo;
  context: AskContext;
  exchanges: Exchange[];
  draft: string;
  setDraft: (text: string) => void;
  pending: string | null;
  problem: string | null;
  shown: Shown | null;
  status: AskStatus | null;
  /** Whether AI may be used. Null until they have said. */
  consent: boolean | null;
  decide: (yes: boolean) => void;
  held: Held | null;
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

/** Room for the chat beside the page, as wide as the page still reads well. */
const DOCK = "(min-width: 1320px) and (min-height: 560px)";
const useRoom = () => useSyncExternalStore((l) => { const m = window.matchMedia(DOCK); m.addEventListener("change", l); return () => m.removeEventListener("change", l); }, () => window.matchMedia(DOCK).matches, () => false);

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
  const { place, anchor, page, context, exchanges, draft, setDraft, pending, problem, status, consent, decide, held, send, close, clear, widen, reader, preview, setContext, notice, perform, undoable, undo, shown } = props;
  const voice = status && voiceReady(status.voice) ? status.voice : "off";
  const input = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const latest = exchanges.at(-1) ?? null;
  const thread = useRef<HTMLDivElement>(null), newest = useRef<HTMLDivElement>(null);
  const roomy = useRoom();
  // Beside the page when there is room. Next to the words, when it was opened from some.
  const docked = place === "floating" && roomy && !anchor.rect;
  const titled = page.methods.find((m) => m.id === context.methodId)?.title;
  const phrase = context.phrase && (context.phrase.length > 42 ? `${context.phrase.slice(0, 40)}…` : context.phrase);
  const version = context.variant && !context.variant.endsWith(".science") ? ` (${{ copper: "copper IUD" }[context.variant.split(".")[1]] ?? context.variant.split(".")[1]})` : "";
  /** What a short question would be about, when that is narrower than the page. */
  const about = [phrase ? phrase[0].toUpperCase() + phrase.slice(1) : null, titled && (context.on.length !== 1 || context.on[0] !== context.methodId || version) ? titled + version : null].filter(Boolean).join(" · ");
  const useGroq = Boolean(status?.groq) && consent === true;
  const [menu, setMenu] = useState(false);
  const undecided = Boolean(status?.groq) && consent === null;
  const choosing = undecided && (exchanges.length === 0 || held !== null) && !pending;

  // Opening puts the cursor in the box, unless that would undo a selection.
  useEffect(() => {
    if (anchor.keep) panel.current?.focus({ preventScroll: true });
    else input.current?.focus({ preventScroll: true });
  }, [place, anchor]);

  // The page moves over to make room. Whatever was being read stays where it was on screen.
  useLayoutEffect(() => {
    if (!docked) return;
    const root = document.documentElement;
    const mark = [...document.querySelectorAll("#main h1, #main h2, #main h3, #main p, #main li")].find((e) => e.getBoundingClientRect().top > 60 && e.checkVisibility());
    const shift = (change: () => void) => {
      const was = mark?.getBoundingClientRect().top;
      change();
      if (mark?.isConnected && was !== undefined && window.scrollY > 0) window.scrollBy({ top: mark.getBoundingClientRect().top - was, behavior: "instant" });
    };
    shift(() => root.setAttribute("data-ask-docked", ""));
    return () => shift(() => root.removeAttribute("data-ask-docked"));
  }, [docked]);

  const shownDone = Boolean(shown?.done);
  useEffect(() => {
    const box = panel.current;
    if (place !== "floating" || docked || !box) return;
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
      box.style.removeProperty("left");
      box.style.removeProperty("top");
    };
    // A picture that has just moved into view gets its room back.
  }, [place, docked, anchor, shownDone]);

  // Escape works wherever the focus went, such as after a tapped suggestion.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || panel.current?.contains(document.activeElement) || document.querySelector("[data-term-card], dialog[open], [role=dialog]")) return;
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
  // The newest question goes to the top if its answer is long, and stays with the talk if not.
  useEffect(() => {
    const box = thread.current, mine = newest.current;
    if (box && mine) box.scrollTop += mine.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
  }, [exchanges.length, pending, held]);

  const back = () => input.current?.focus({ preventScroll: true });
  return createPortal(
    <div
      ref={panel}
      data-ask-panel
      data-place={docked ? "docked" : place}
      data-peek={place === "sheet" && shownDone ? "" : undefined}
      role="region"
      aria-label="Ask Ova"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        if (menu) return setMenu(false), void panel.current?.querySelector<HTMLElement>("[data-ask-menu-button]")?.focus();
        close();
      }}
      className="ask-panel"
    >
      <div className="ask-head">
        <span aria-hidden="true" className="ask-face">o</span>
        <h2 className="min-w-0 flex-1 font-heading text-[1.1875rem] leading-tight font-bold">
          Ova <span data-ask-mode className="ml-0.5 font-sans text-[0.8125rem] font-medium text-ink-soft">{useGroq || undecided ? "AI" : "No AI"}</span>
        </h2>
        <button type="button" data-ask-menu-button aria-label="Chat options" aria-expanded={menu} aria-controls={`${id}-menu`} onClick={() => setMenu(!menu)} className="ask-round">
          <Icon name="more" className="size-6 [stroke-width:3.500]" />
        </button>
        <button type="button" aria-label="Close Ask Ova" onClick={() => close()} className="ask-round">
          <Icon name="close" />
        </button>
      </div>
      {menu && <Menu {...props} id={`${id}-menu`} useGroq={useGroq} latest={latest} voice={voice !== "off"} clear={clear} done={() => (setMenu(false), back())} />}

      <div ref={thread} data-ask-thread className="ask-thread">
        <p className="sr-only">Conversation with Ova</p>
        {!latest && !pending && !held && (
          <div className="ask-theirs">
            <p>{context.phrase ? <>Ask me about “{phrase}”.</> : titled ? <>Ask me anything about {titled.replace(/^The /, "the ")}.</> : page.methods.length === 2 ? <>Ask me about {page.methods.map((m) => m.title.replace(/^The /, "the ")).join(" or ")}.</> : "Ask me anything about birth control."}</p>
          </div>
        )}
        <ol className="contents">
          {exchanges.map((e) => (
            <li key={e.id} ref={e === latest && !pending && !held ? (el) => void (newest.current = el as unknown as HTMLDivElement) : undefined} aria-live={e === latest ? "polite" : undefined}>
              <p className="ask-mine">{e.question}</p>
              <Answer {...props} exchange={e} last={e === latest} />
            </li>
          ))}
        </ol>
        <div aria-live="polite" aria-busy={pending !== null}>
          {pending && (
            <div ref={newest}>
              <p className="ask-mine">{pending}</p>
              <p className="ask-theirs ask-looking" aria-label="Thinking…"><i /><i /><i /></p>
            </div>
          )}
          {held && (
            <div ref={newest}>
              <p className="ask-mine">{held.question}</p>
            </div>
          )}
          {choosing && <Consent held={held !== null} voice={voice === "groq"} decide={(yes) => (decide(yes), back())} />}
          {notice && !pending && (
            <div data-ask-notice className="ask-theirs mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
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
            <p role="alert" className="mt-3 border-l-[3px] border-warning pl-4">
              {problem}
            </p>
          )}
        </div>
        {!latest && !pending && !held && !draft && (
          <button type="button" data-starter onClick={() => (void send(suggestion(context)), back())} className="ask-chip mt-3">
            {suggestion(context)}
          </button>
        )}
      </div>

      <div className="ask-box">
        {about && (
          <p data-ask-about className="ask-about">
            <span className="min-w-0 truncate">About: {about}</span>
            <button type="button" aria-label={`Stop asking about ${about}`} onClick={() => (widen(), back())}>
              <Icon name="close" className="size-4" />
            </button>
          </p>
        )}
        <AskComposer
          mode={voice}
          reader={reader}
          draft={draft}
          setDraft={setDraft}
          context={context}
          setContext={setContext}
          nameOf={(c) => page.methods.find((m) => m.id === c.methodId)?.title ?? (page.methods.map((m) => m.title).join(" and ") || "This page")}
          placeholder="Message Ova"
          fallback={context.phrase && !latest ? "What does this mean?" : ""}
          describedBy={`${id}-how`}
          busy={pending !== null}
          onSend={(text, agreed) => void send(text, {}, agreed)}
          preview={preview}
          inputRef={input}
        />
        <p id={`${id}-how`} className="mt-1.5 text-center text-[0.8125rem] leading-snug text-ink-soft">
          {status?.stage === "draft" && "Draft for clinical review. "}
          {useGroq ? "AI can make mistakes." : consent === false || (status && !status.groq) ? "Answers come from Ova’s guides, without AI." : ""}
          {voice === "mock" && " Voice is in practice mode."}
        </p>
      </div>
    </div>,
    document.body,
  );
}

const QUIET = "inline-flex min-h-[40px] items-center gap-1 text-[0.9375rem] font-semibold text-action hover:underline underline-offset-4";

/** Asked once, before anything is sent. Either answer works. */
function Consent({ held, voice, decide }: { held: boolean; voice: boolean; decide: (yes: boolean) => void }) {
  return (
    <div data-ask-consent role="group" aria-label="How should Ova answer?" className="ask-theirs mt-3">
      <p className="font-semibold text-primary">{held ? "First, may I use AI to answer?" : "May I use AI to answer?"}</p>
      <p className="mt-1 text-[0.9375rem]">
        If yes, your messages go to a company called Groq, which runs the AI. Leave out your name and health details.{voice && " Voice recordings go there too, and I’ll ask before the first one."} If no, I’ll look things up in Ova’s guides, and nothing goes to an AI.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => decide(true)} className="btn btn-primary px-5! py-1.5!">
          Use AI
        </button>
        <button type="button" onClick={() => decide(false)} className="btn btn-quiet bg-surface px-5! py-1.5!">
          No AI
        </button>
      </div>
    </div>
  );
}

const SIMPLER = "Say it more simply";
const simplifies = (e: Exchange | null) => !e?.reply?.chat && Boolean(e?.reply?.excerpts.some((x) => x.plain && x.plain !== x.text));

/** Everything that is not the talk itself. */
function Menu({ id, latest, useGroq, status, consent, decide, send, setLevel, clear, done, reader, readAloud, voice }: Props & { id: string; latest: Exchange | null; useGroq: boolean; voice: boolean; done: () => void }) {
  const saved = useVisitQuestions().some((q) => q.text === latest?.question);
  const speaks = useSyncExternalStore(reader.subscribe, () => (reader.voice ? (reader.speaking ? "speaking" : "ready") : "none"), () => "none");
  const said = Boolean(latest?.reply?.chat || latest?.reply?.excerpts.length);
  const item = "flex min-h-[44px] w-full items-center gap-3 rounded-[10px] px-3 text-left font-medium text-primary hover:bg-selected disabled:text-ink-soft";
  const run = (what: () => void) => () => (what(), done());
  return (
    <div id={id} role="group" aria-label="Chat options" data-ask-menu className="ask-menu">
      {said && (simplifies(latest) || (useGroq && latest?.reply?.via === "groq")) && (
        <button type="button" className={item} onClick={run(() => (latest?.reply?.chat ? void send(SIMPLER) : setLevel("plain")))}>
          {SIMPLER}
        </button>
      )}
      {said && speaks !== "none" && (
        <button type="button" className={item} onClick={run(readAloud)}>
          <Icon name={speaks === "speaking" ? "stop" : "sound"} /> {speaks === "speaking" ? "Stop reading" : "Read aloud, in this device’s voice"}
        </button>
      )}
      {latest && (
        <button type="button" disabled={saved} className={item} onClick={run(() => addQuestion(latest.question))}>
          <Icon name={saved ? "check" : "plus"} /> {saved ? "Saved for your visit" : "Save my question for a visit"}
        </button>
      )}
      {latest && (
        <button type="button" className={item} onClick={run(clear)}>
          <Icon name="reset" /> Clear conversation
        </button>
      )}
      {status?.groq && (
        <button type="button" role="switch" aria-checked={consent === true} className={`${item} justify-between`} onClick={() => decide(consent !== true)}>
          Use AI <span aria-hidden="true" className="ask-switch" data-on={consent === true || undefined} />
        </button>
      )}
      <p className="px-3 pt-2 pb-1 text-[0.875rem] leading-snug text-ink-soft">
        {useGroq ? "Your question and the last few messages go to Groq, which runs the AI. Leave out your name and health details." : "Your questions go only to Ova. No AI company sees them."} Ova saves nothing, and this chat is gone when you close the page.
        {voice && status?.voice === "groq" && " Voice recordings go to Groq to become text, and you’re asked first."}
      </p>
    </div>
  );
}

function Answer({ exchange, last, ...props }: Props & { exchange: Exchange; last: boolean }) {
  const { question, reply, care } = exchange;
  const { status, choose, level } = props;
  const [open, setOpen] = useState(false);
  const id = useId();
  if (care) return <Care kind={care} question={question} context={props.context} emergency={status?.emergency ?? null} />;
  if (!reply) return null;
  const { excerpts, chat } = reply, written = chat !== null, small = chat?.small ?? false;
  const simpler = last && level === "plain", deep = last && (level === "deep" || (level === null && reply.deep));
  const source = open || deep;
  return (
    <div data-ask-answer={reply.kind} data-via={reply.via} data-fell-back={reply.fellBack || undefined} className="ask-answer">
      <div className="ask-theirs">
        {written && (
          <p data-ask-say>
            <Terms text={speakable(chat.text)} />
          </p>
        )}
        {reply.message && <p data-ask-say>{reply.message}</p>}
        {!written && excerpts.map((e, i) => (
          <p key={e.passageId} data-ask-say className="not-first:mt-2">
            {excerpts.length > 1 && e.who && e.who !== excerpts[i - 1]?.who && <span className="block text-[0.9375rem] font-bold text-action">{e.who}</span>}
            <Terms text={speakable(simpler && e.plain ? e.plain : e.text)} />
          </p>
        ))}
        {simpler && !simplifies(exchange) && !written && excerpts.length > 0 && <p className="mt-1 text-[0.9375rem] text-ink-soft">That’s the simplest way Ova can say it.</p>}
        {reply.note && <p data-ask-say className="mt-2 text-[0.9375rem] text-ink-soft">{reply.note}</p>}
        {last && reply.choices.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {reply.choices.map((c) => (
              <button key={c.id} type="button" onClick={() => choose(c, question)} className="btn btn-quiet bg-surface px-4! py-1.5!">
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 pl-4 empty:hidden">
        {excerpts.length > 0 && (
          <button type="button" aria-expanded={source} aria-controls={`${id}-source`} onClick={() => (deep ? props.setLevel("plain") : setOpen(!open))} className={QUIET}>
            Source <Icon name="chevron" className={`size-4 [stroke-width:2.500] ${source ? "rotate-180" : "-rotate-90"}`} />
          </button>
        )}
        {reply.fellBack && <span className="text-[0.875rem] text-ink-soft">Looked up, not AI</span>}
        {last && <Next {...props} action={reply.action} />}
        {reply.links.map((l) => (
          <Link key={l.href} href={l.href} className={QUIET}>
            {l.label}
          </Link>
        ))}
      </div>
      {source && excerpts.length > 0 && (
        <div id={`${id}-source`} data-ask-deeper className="mt-1 ml-4 space-y-2 border-l-2 border-action/30 pl-3 text-[0.9375rem]">
          {excerpts.some((e) => /^(fact|number)\./.test(e.passageId))
            ? excerpts.map((e) => <Basis key={e.passageId} excerpt={e} written={written} />)
            : [...excerpts, ...reply.deeper].filter((e, i, all) => all.findIndex((o) => o.source === e.source) === i).slice(0, 1).map((e) => <Source key={e.passageId} excerpt={e} go={props.source} />)}
          {reply.deeper.map((e) => (
            <p key={e.passageId} data-ask-say={deep || undefined}>
              <span className="text-ink-soft">The full guide says: </span>
              {e.text}
            </p>
          ))}
          <p className="text-sm text-ink-soft">{reply.via === "groq" ? "AI wrote the answer from the facts above, and Ova checked it against them first." : reply.fellBack ? "The AI couldn’t answer, so Ova looked this up itself." : "The words are Ova’s. No AI wrote them."}</p>
        </div>
      )}
      {reply.stage === null && !small && <CareLinks />}
    </div>
  );
}

/** One fact behind an answer, and the published pages it was written from. */
function Basis({ excerpt, written }: { excerpt: Excerpt; written: boolean }) {
  return (
    <div data-ask-source={excerpt.passageId}>
      {written && <p>{excerpt.text}</p>}
      <p className="text-sm text-ink-soft">
        {excerpt.references.length ? "From " : "From Ova’s own draft guide"}
        {excerpt.references.map((r, i) => (
          <span key={r.url}>
            {i > 0 && ", and "}
            <a href={r.url} className="text-action underline">
              {r.title}
            </a>{" "}
            ({r.publisher})
          </span>
        ))}
        .
      </p>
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
      <button type="button" onClick={() => runningClock()?.pause()} className={QUIET}>
        <Icon name="stop" /> Stop
      </button>
    );
  if (!action) return null;
  if (action.type === "link")
    return (
      <Link href={action.href} className={QUIET}>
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
      <button type="button" onClick={() => act(action, "show")} className={QUIET}>
        Go to “{action.name}”
      </button>
    );
  if (action.type === "figure" && (action.stepId || action.id.startsWith("pair:")) && able.play && onStage && !calm)
    return (
      <>
        <button type="button" onClick={() => act(action, "play")} className={QUIET}>
          <Icon name="play" /> {able.switches ? "Play the animation" : "Play this part"}
        </button>
        {solid}
      </>
    );
  return (
    <>
      {!onStage && able.show && (
        <button type="button" onClick={() => act(action, "show")} className={QUIET}>
          <Icon name="target" className="size-[18px]" /> Show me
        </button>
      )}
      {solid}
    </>
  );
}

/** Real help, with no model, no guess and no waiting. */
function Care({ kind, question, context, emergency }: { kind: CareKind; question: string; context: AskContext; emergency: string | null }) {
  const { title, body } = CARE_COPY[kind];
  const saved = useVisitQuestions().some((q) => q.text === question);
  return (
    <div data-ask-care={kind} role={kind === "urgent" ? "alert" : undefined} className={`mt-2 border-l-[3px] pl-4 ${kind === "personal" ? "border-action" : "border-warning"}`}>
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
          {emergency}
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
