"use client";

import { usePathname } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { checkCare, type CareKind } from "@/lib/ask/care";
import { parseCommand, resolveCommand, SUGGESTIBLE, type Doable, type Resolved, type SceneInfo } from "@/lib/ask/commands";
import { MAX_HISTORY, MAX_QUESTION, TOPIC_IDS, type AskContext, type AskReply, type AskRequest, type AskStatus, type Choice, type Excerpt, type PageAction } from "@/lib/ask/types";
import { isMethodId, type MethodId } from "@/lib/content/ids";
import type { TermEntry } from "@/lib/content/plain";
import type { TargetId } from "@/lib/visual/registry";
import { runningClock } from "@/lib/explainer/clock";
import { pageReader } from "@/lib/voice/speech";
import { scrollBehavior, useWide } from "../visual/use-wide";
import { TermsProvider } from "../terms/terms";
import { AskPanel } from "./ask-panel";
import type { AskFigure, AskPageInfo, AskPlace, OpenRequest } from "./ask-types";
import { findRange, highlight } from "./find-text";
import { DoubleClickAsk, SelectionAsk } from "./selection-ask";

/** A question waiting for someone to say whether AI may answer it. It has gone nowhere. */
export type Held = { question: string; change: Partial<AskContext> };
export type Exchange = { id: number; question: string; reply: AskReply | null; care: CareKind | null };
/** What the current answer has done to the page, and what it still can. */
export type Shown = { figure: string | null; mark: string; done: boolean };
/** What a picture command did, or needs to know before it does anything. */
export type Notice = { text: string; options: Doable[] };
/** The last answer said another way, when someone asks for that. */
export type Level = "plain" | "deep" | null;

/** Enough to put one visual change back. */
type Snapshot = { scrollY: number; path: string; context: AskContext; restore: Map<string, () => void>; shown: Shown | null };
const MAX_UNDO = 20;

type AskApi = {
  open: (request?: OpenRequest) => void;
  setPage: (page: AskPageInfo) => () => void;
  addFigure: (figure: AskFigure) => () => void;
  /** The visitor picked a method or version themselves. */
  note: (picked: { methodId: MethodId | null; variant?: string | null }) => void;
  /** A way to show one word in the picture, if a picture here has it. */
  findTerm: (entry: TermEntry, methodId: MethodId | null) => (() => void) | null;
  /** Forgets the whole conversation, for a shared device. */
  wipe: () => void;
};
const Api = createContext<AskApi | null>(null);
/** True where Ask Ova must stay away altogether, such as Clinic mode. */
const Quiet = createContext(false);
export const AskQuiet = ({ children }: { children: ReactNode }) => <Quiet value={true}>{children}</Quiet>;
export const useQuiet = () => useContext(Quiet);

export function useAsk(): AskApi {
  const api = useContext(Api);
  if (!api) throw new Error("useAsk needs an AskProvider above it.");
  return api;
}

const PLAIN: AskPageInfo = { kind: "other", methods: [], back: "Back to the page" };
const EMPTY: AskContext = { page: "other", on: [], pair: [], methodId: null, variant: null, topic: null, phrase: null };
/** Longer than the server allows Groq, so its own fallback arrives first. */
const PATIENCE = 12_000;
/** What was just said, for a follow-up. Care questions are never passed on. */
const talkSoFar = (list: Exchange[]) => list.filter((e) => !e.care && e.reply).slice(-MAX_HISTORY).map((e) => ({ q: e.question, a: e.reply!.chat?.text ?? null }));

const inView = (element: Element | null) => {
  if (!element?.checkVisibility()) return false;
  const { top, bottom, height } = element.getBoundingClientRect();
  return Math.min(bottom, window.innerHeight) - Math.max(top, 60) > Math.min(height * 0.4, 260);
};

/** Reads the method and topic from the part of the page an element sits in. */
function placeOf(element: Element | null): AskPlace | null {
  const section = element?.closest<HTMLElement>("[data-ask-topic]");
  if (!section) return null;
  const method = element!.closest("[data-ask-method]")?.getAttribute("data-ask-method"), topic = section.getAttribute("data-ask-topic");
  return { section, methodId: isMethodId(method) ? method : null, topic: TOPIC_IDS.find((t) => t === topic) ?? null };
}
/** Drawn parts that stand for a word, when no animation shows it. */
const TERM_TARGET: Record<string, TargetId[]> = { ovary: ["ovary", "ovary-left"], egg: ["ovary", "ovary-left"], ovulation: ["ovary", "ovary-left"], uterus: ["uterus"], "uterine lining": ["lining"], cervix: ["cervix"], "cervical mucus": ["cervix"], vagina: ["vagina"], "fallopian tube": ["tube", "tube-left"] };
/** What the picture's own label says for a word. */
const TERM_LABEL: Record<string, string> = { hormone: "hormone", estrogen: "hormone", progestin: "hormone", "pituitary gland": "pituitary", LH: "lh", ovulation: "egg", egg: "egg", "cervical mucus": "cervix", "uterine lining": "lining", "fallopian tube": "tube", IUD: "uterus" };

/** Apart from the rest, so pages with changing addresses can still be built. */
function RouteWatch({ onMove }: { onMove: () => void }) {
  const pathname = usePathname();
  const last = useRef(pathname);
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    onMove();
  }, [pathname, onMove]);
  return null;
}

/**
 * Ask Ova. One conversation, held in memory only, that opens beside
 * whatever is being read and moves the figures that are already there.
 */
export function AskProvider({ terms, children }: { terms: TermEntry[]; children: ReactNode }) {
  const wide = useWide();
  const page = useRef<AskPageInfo>(PLAIN);
  const figures = useRef(new Map<string, AskFigure>());
  const picked = useRef<{ methodId: MethodId | null; variant: string | null }>({ methodId: null, variant: null });
  const before = useRef<{ scrollY: number; path: string; trigger: HTMLElement | null; restore: Map<string, () => void> } | null>(null);
  const flight = useRef<{ turn: number; abort: AbortController | null; methodId: MethodId | null; variant: string | null; question: string }>({ turn: 0, abort: null, methodId: null, variant: null, question: "" });
  const arriving = useRef<string[] | null>(null);
  const asking = useRef<Promise<AskStatus | null> | null>(null);

  const [slot, setSlot] = useState<AskPlace | null>(null);
  const [anchor, setAnchor] = useState<{ rect: DOMRect | null; keep: boolean; count: number }>({ rect: null, keep: false, count: 0 });
  const [opened, setOpened] = useState(false);
  const [info, setInfo] = useState<AskPageInfo>(PLAIN);
  const [context, setContextState] = useState<AskContext>(EMPTY);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [status, setStatus] = useState<AskStatus | null>(null);
  /** Whether AI may be used. Null until they choose, and forgotten with the page. */
  const [consent, setConsent] = useState<boolean | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [level, setLevel] = useState<Level>(null);
  const [undoable, setUndoable] = useState(0);
  const undos = useRef<Snapshot[]>([]);
  const [reader] = useState(pageReader);

  // Callbacks from the page need today's values without being rebuilt.
  const now = useRef({ context, slot, opened, wide, status, consent, shown, exchanges });
  useEffect(() => {
    now.current = { context, slot, opened, wide, status, consent, shown, exchanges };
  });
  const setContext = useCallback((next: AskContext) => {
    now.current.context = next;
    setContextState(next);
  }, []);

  /** The part of the page being read: the last one to start above the middle of the screen. */
  const nearest = useCallback((): AskPlace | null => {
    const line = window.innerHeight * 0.45;
    let best: Element | null = null, top = -Infinity;
    for (const section of document.querySelectorAll("#main [data-ask-topic]")) {
      if (!section.checkVisibility()) continue;
      const y = section.getBoundingClientRect();
      if (y.top < line && y.bottom > 60 && y.top > top) [best, top] = [section, y.top];
    }
    return placeOf(best);
  }, []);

  /** Drops a request that no longer matches the page. Nothing it returns is used. */
  const drop = useCallback(() => {
    flight.current.abort?.abort();
    flight.current = { ...flight.current, turn: flight.current.turn + 1, abort: null };
    setPending(null);
  }, []);

  const clearMarks = useCallback(() => {
    highlight([]);
    document.querySelectorAll("[data-ask-lit]").forEach((el) => el.removeAttribute("data-ask-lit"));
  }, []);

  /** Remembers the page as it is, just before one visual change. */
  const remember = useCallback(() => {
    const { context: at, shown: last } = now.current;
    undos.current = [...undos.current.slice(1 - MAX_UNDO), { scrollY: window.scrollY, path: window.location.pathname, context: at, shown: last, restore: new Map([...figures.current].map(([key, f]) => [key, f.save()])) }];
    setUndoable(undos.current.length);
  }, []);
  const forget = useCallback(() => {
    undos.current = [];
    setUndoable(0);
    setNotice(null);
    setLevel(null);
  }, []);

  /** Puts figures back, unless the visitor has moved them since. */
  const restore = useCallback(() => {
    const { shown: last } = now.current;
    const figure = last?.figure ? figures.current.get(last.figure) : null;
    if (figure && (!last!.mark || figure.mark() === last!.mark)) before.current?.restore.get(figure.key)?.();
    runningClock()?.pause();
    clearMarks();
    setShown(null);
  }, [clearMarks]);

  const close = useCallback((how: "close" | "back" | "leave" = "close") => {
    drop();
    reader.stop();
    forget();
    const start = before.current;
    if (how === "leave") clearMarks();
    else restore();
    setOpened(false);
    setSlot(null);
    setProblem(null);
    before.current = null;
    if (!start || how === "leave") return;
    requestAnimationFrame(() => {
      if (how === "back" && start.path === window.location.pathname) window.scrollTo({ top: start.scrollY, behavior: scrollBehavior() });
      const trigger = start.trigger?.isConnected ? start.trigger : null;
      trigger?.focus({ preventScroll: true });
    });
  }, [drop, restore, clearMarks, reader, forget]);

  /** Finds out which ways of answering exist here. It says nothing about the reader. */
  const learn = useCallback(async (): Promise<AskStatus | null> => {
    if (now.current.status) return now.current.status;
    asking.current ??= fetch("/api/ask", { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<AskStatus>) : null)).catch(() => null);
    const found = await asking.current;
    asking.current = null;
    if (found) {
      now.current.status = found;
      setStatus(found);
    }
    return found;
  }, []);

  const open = useCallback((request: OpenRequest = {}) => {
    const info = page.current;
    const place = (request.phrase ? placeOf(request.trigger ?? null) : null) ?? nearest();
    const on = info.methods.map((m) => m.id);
    // A pick in the figures counts only where those figures are being read.
    const chosen = place && place.methodId === null && (place.topic === "how" || place.topic === "device") ? picked.current : { methodId: null, variant: null };
    const methodId = request.methodId !== undefined ? request.methodId : (place?.methodId ?? chosen.methodId ?? (on.length === 1 ? on[0] : null));
    const variant = request.variant ?? (picked.current.methodId === methodId ? picked.current.variant : null);
    setContext({ page: info.kind, on, pair: on.length === 2 ? on : now.current.context.pair, methodId, variant, topic: request.topic !== undefined ? request.topic : (place?.topic ?? null), phrase: request.phrase?.slice(0, 200) ?? null });
    if (!before.current) {
      const focused = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      const trigger = request.trigger ?? focused ?? null;
      before.current = { scrollY: window.scrollY, path: window.location.pathname, trigger, restore: new Map([...figures.current].map(([key, f]) => [key, f.save()])) };
    }
    setProblem(null);
    setNotice(null);
    setAnchor(({ count }) => ({ rect: request.anchor ?? (request.phrase ? (request.trigger?.getBoundingClientRect() ?? null) : null), keep: Boolean(request.keep), count: count + 1 }));
    setInfo(info);
    setSlot(place);
    setOpened(true);
    void learn();
  }, [nearest, setContext, learn]);

  /** Scrolls so that something sits above the phone sheet, or in view. */
  const bring = useCallback((element: Element | Range) => {
    const rect = element.getBoundingClientRect();
    const bar = document.querySelector("[data-sticky-bar]")?.checkVisibility() ? 118 : 72;
    const room = now.current.wide ? window.innerHeight : window.innerHeight * 0.5;
    if (rect.top >= bar && rect.bottom <= room - 8) return;
    window.scrollBy({ top: rect.top - bar - (now.current.wide ? 60 : 4), behavior: scrollBehavior() });
  }, []);

  const roots = useCallback((methodId: string | null) => {
    const { slot: place } = now.current;
    const own = methodId && place ? [...place.section.querySelectorAll(`[data-ask-method="${methodId}"]`)] : [];
    const main = document.getElementById("main");
    return [...own, ...(place ? [place.section] : []), ...(main ? [main] : [])];
  }, []);

  /** The figure to use: beside the answer first, then on screen, then any. */
  const figureFor = useCallback((action: PageAction): AskFigure | null => {
    const fits = [...figures.current.values()].filter((f) => f.element()?.checkVisibility() && f.fit(action));
    const { slot: place } = now.current;
    return fits.find((f) => place?.section.contains(f.element())) ?? fits.find((f) => inView(f.element())) ?? fits[0] ?? null;
  }, []);

  const settle = useCallback((figure: AskFigure, then?: () => void) => {
    // Ours from this moment, so going back at once still puts it back.
    const changing: Shown = { figure: figure.key, mark: "", done: false };
    now.current.shown = changing;
    setShown(changing);
    // Wait for the redraw itself, not a fixed time, so a busy page cannot note
    // the old picture as the new one. Asking for what is already shown ends it.
    const was = figure.mark();
    const look = (tries: number) => requestAnimationFrame(() => {
      if (!now.current.opened || now.current.shown !== changing) return;
      const latest = figures.current.get(figure.key) ?? figure;
      if (latest.mark() === was && tries < 12) return void look(tries + 1);
      requestAnimationFrame(() => {
        if (!now.current.opened) return;
        setShown({ figure: figure.key, mark: latest.mark(), done: true });
        then?.();
      });
    });
    look(0);
  }, []);

  const markWords = useCallback((excerpts: Excerpt[]) => {
    const { context: at } = now.current;
    const ranges = excerpts.flatMap((e) => findRange(roots(e.passageId.split(".")[0] || at.methodId), e.find) ?? []);
    highlight(ranges);
    return ranges;
  }, [roots]);

  /** At most one change to the page, and only one that nobody could mind. */
  const apply = useCallback((reply: AskReply) => {
    clearMarks();
    const { action } = reply;
    const { slot: place, wide: isWide } = now.current;
    let target: Element | null = null;
    if (action && (action.type === "figure" || action.type === "part")) {
      const figure = figureFor(action);
      const near = figure && (inView(figure.element()) || Boolean(place?.section.contains(figure.element())));
      if (figure && near && figure.fit(action) === "now") {
        remember();
        figure.show(action);
        target = figure.element();
        settle(figure, () => {
          markWords(reply.excerpts);
          if (!isWide && target) bring(target);
        });
        return;
      }
    }
    if (action?.type === "row") {
      const row = [...document.querySelectorAll(`[data-row="${action.rowId}"]`)].find((el) => el.checkVisibility());
      row?.setAttribute("data-ask-lit", "");
      setShown({ figure: null, mark: "", done: inView(row ?? null) });
    } else setShown(action ? { figure: null, mark: "", done: false } : null);
    requestAnimationFrame(() => {
      const [first] = markWords(reply.excerpts);
      if (!isWide && first && place?.section.contains(first.startContainer)) bring(first);
    });
  }, [clearMarks, figureFor, settle, markWords, bring, remember]);

  /** The picture a command is about: moving, just used, beside, then on screen. */
  const figureInUse = useCallback((): AskFigure | null => {
    const all = [...figures.current.values()].filter((f) => f.element()?.checkVisibility());
    const { slot: place, shown: last } = now.current;
    const moving = runningClock() ? all.find((f) => f.element()!.querySelector("[data-playing]")) : null;
    const used = all.find((f) => f.key === last?.figure && (inView(f.element()) || place?.section.contains(f.element())));
    return moving ?? used ?? all.find((f) => place?.section.contains(f.element())) ?? all.find((f) => inView(f.element())) ?? (page.current.kind === "guide" ? all[0] : null) ?? null;
  }, []);
  const resolve = useCallback((spoken: NonNullable<ReturnType<typeof parseCommand>>): Resolved | null => {
    const scene: SceneInfo | null = figureInUse()?.scene() ?? null;
    const last = now.current.exchanges.at(-1)?.reply;
    return resolveCommand(spoken, { scene, answered: Boolean(last?.excerpts.length), canUndo: undos.current.length > 0, canLeave: window.history.length > 1, back: page.current.back, calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches, canRead: reader.voice !== null });
  }, [figureInUse, reader]);
  /** Names what the words in the box would do, so the button can say it. */
  const preview = useCallback((text: string): Doable | null => {
    const spoken = checkCare(text, now.current.context.methodId) ? null : parseCommand(text);
    const found = spoken && resolve(spoken);
    return found?.state === "confirm" || found?.state === "run" ? found.act : null;
  }, [resolve]);

  const undo = useCallback(() => {
    const last = undos.current.pop();
    setUndoable(undos.current.length);
    if (!last || last.path !== window.location.pathname) return;
    runningClock()?.pause();
    clearMarks();
    for (const [key, back] of last.restore) if (figures.current.has(key)) back();
    setContext(last.context);
    setShown(null);
    requestAnimationFrame(() => window.scrollTo({ top: last.scrollY, behavior: scrollBehavior() }));
    setNotice({ text: "Undone.", options: [] });
  }, [clearMarks, setContext]);

  /** Lines for the voice: what is on screen, and nothing else. */
  const readAloud = useCallback(() => {
    if (reader.speaking) return reader.stop();
    const reply = now.current.exchanges.at(-1)?.reply;
    if (!reply) return;
    // The newest answer only, and what state it is in.
    const newest = [...document.querySelectorAll("[data-ask-panel] [data-ask-answer]")].at(-1);
    const lines = [...(newest?.querySelectorAll<HTMLElement>("[data-ask-say]") ?? [])].map((el) => el.textContent ?? "");
    if (lines.length) reader.read([...lines, ...(reply.stage === "draft" ? ["Draft, not clinically reviewed."] : [])]);
  }, [reader]);

  const perform = useCallback((doable: Doable) => {
    const { id, order, done } = doable;
    setNotice(null);
    if (id === "pause") {
      runningClock()?.pause();
      reader.stop();
      return setNotice({ text: done, options: [] });
    }
    if (id === "undo") return undo();
    if (id === "return") return close("back");
    if (id === "back") return window.history.back();
    if (id === "read") return reader.speaking ? undefined : readAloud();
    if (id === "simpler" || id === "science") return setLevel(id === "simpler" ? "plain" : "deep");
    const figure = figureInUse();
    if (!figure || !order) return;
    // The picture changed since this was offered, so it may mean something else.
    if (JSON.parse(doable.key)[0] !== figure.scene().figure || (order.do !== "step" && JSON.parse(doable.key)[1] !== figure.scene().kind)) return setNotice({ text: "The picture has changed since then, so nothing was moved. Say it again for this one.", options: [] });
    remember();
    figure.order(order);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const after = figures.current.get(figure.key) ?? figure, scene = after.scene(), element = after.element();
      setShown({ figure: after.key, mark: after.mark(), done: true });
      if (element && (!now.current.wide || !inView(element))) bring(element);
      setNotice({ text: done || (scene.step ? `Step ${scene.step.index + 1} of ${scene.step.count}: ${scene.step.name}.` : ""), options: [] });
    }));
  }, [undo, close, readAloud, figureInUse, remember, bring, reader]);

  /**
   * Handles a picture command here. Anything that moves the camera, plays or
   * changes the view goes ahead only if the button had already named it.
   */
  const command = useCallback((found: Resolved, agreed: string | null) => {
    if (found.state === "run" || (found.state === "confirm" && found.act.key === agreed)) return perform(found.act);
    if (found.state === "confirm") return setNotice({ text: "", options: [found.act] });
    setNotice({ text: found.message, options: found.state === "choose" ? found.options : [] });
  }, [perform]);

  const send = useCallback(async (question: string, change: Partial<AskContext> = {}, agreed: string | null = null) => {
    const text = question.trim().slice(0, MAX_QUESTION);
    if (!text) return;
    drop();
    reader.stop();
    setProblem(null);
    setNotice(null);
    // Care is decided here first. It needs no server, model or network.
    const care = checkCare(text, now.current.context.methodId);
    const spoken = care ? null : parseCommand(text);
    const { exchanges: soFar, status: service, consent: agreedToAi } = now.current;
    // A written answer is put another way by whoever wrote it. A quoted one is unfolded here.
    const again = (spoken?.id === "simpler" || spoken?.id === "science") && Boolean(service?.groq) && agreedToAi === true && Boolean(soFar.at(-1)?.reply?.chat);
    const found = spoken && !again && resolve(spoken);
    if (found) {
      setDraft("");
      return command(found, agreed);
    }
    const { context: at, exchanges: earlier, slot: place } = now.current;
    // "What about the ring?" means the step on screen, if that is all there is to go on.
    const beside = [...figures.current.values()].find((f) => place?.section.contains(f.element()));
    const step = earlier.length === 0 && at.topic === "how" && beside?.scene().step?.delivery ? { topic: "delivery" as const } : {};
    const asked: AskContext = { ...at, can: undefined, ...step, ...change };
    setContext(asked);
    setDraft("");
    setLevel(null);
    if (care) {
      restore();
      setExchanges((list) => [...list, { id: Date.now(), question: text, reply: null, care }]);
      return;
    }
    const abort = new AbortController();
    const turn = flight.current.turn + 1;
    flight.current = { turn, abort, methodId: asked.methodId, variant: asked.variant, question: text };
    setHeld(null);
    setPending(text);
    // Nothing they typed leaves this page until they have said how it may be answered.
    const known = await learn();
    if (flight.current.turn !== turn) return;
    if (known?.groq && now.current.consent === null) {
      setPending(null);
      return setHeld({ question: text, change });
    }
    const ai = Boolean(known?.groq) && now.current.consent === true;
    const patience = window.setTimeout(() => abort.abort(), PATIENCE);
    const path = window.location.pathname;
    try {
      const body: AskRequest = { question: text, context: ai ? { ...asked, can: SUGGESTIBLE.filter((id) => ["run", "confirm", "choose"].includes(resolve({ id, part: null })?.state ?? "")) } : asked, mode: ai ? "groq" : "local", ...(earlier.length ? { history: talkSoFar(earlier) } : {}) };
      const response = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: abort.signal, cache: "no-store" });
      if (flight.current.turn !== turn || window.location.pathname !== path) return;
      if (!response.ok) throw new Error(String(response.status));
      const reply = (await response.json()) as AskReply;
      if (flight.current.turn !== turn || window.location.pathname !== path) return;
      setPending(null);
      if (reply.kind === "command") {
        // A model only suggested this, so it always waits for a yes.
        const meant = reply.command && resolve({ id: reply.command, part: null });
        return meant?.state === "run" || meant?.state === "confirm" ? setNotice({ text: "Did you mean this?", options: [meant.act] }) : command(meant ?? { state: "cannot", message: "That isn’t possible with this picture." }, null);
      }
      setContext(reply.context);
      setExchanges((list) => [...list, { id: Date.now(), question: text, reply, care: reply.care }]);
      apply(reply);
    } catch (error) {
      if (flight.current.turn !== turn) return;
      setPending(null);
      setDraft(text);
      setProblem((error as Error).message === "429" ? "That’s a lot of questions at once. Wait a moment, then try again." : "Ova couldn’t look that up. Your question is still here, so you can try again.");
    } finally {
      window.clearTimeout(patience);
    }
  }, [drop, restore, setContext, apply, reader, resolve, command, learn]);
  /** Their answer about AI. A question that was waiting is asked now, the way they chose. */
  const decide = useCallback((yes: boolean) => {
    now.current.consent = yes;
    setConsent(yes);
    const waiting = held;
    setHeld(null);
    if (waiting) void send(waiting.question, waiting.change);
  }, [held, send]);

  const note = useCallback<AskApi["note"]>(({ methodId, variant = null }) => {
    picked.current = { methodId, variant };
    const { context: at, opened: isOpen } = now.current;
    // An offer to move the old picture no longer means the same thing.
    if (isOpen && at.methodId !== methodId) setNotice((n) => (n?.options.length ? null : n));
    if (!isOpen || (at.methodId === methodId && at.variant === variant)) return;
    if (flight.current.abort && (flight.current.methodId !== methodId || flight.current.variant !== variant)) {
      const { question } = flight.current;
      drop();
      setDraft(question);
      setProblem("You picked something else, so that answer was dropped. Ask again for this one.");
    }
    setContext({ ...at, methodId, variant, phrase: null });
  }, [drop, setContext]);

  const setPage = useCallback((next: AskPageInfo) => {
    page.current = next;
    picked.current = { methodId: null, variant: null };
    // Opened while the page was still getting ready, or the page now shows another method.
    const { opened: isOpen, context: at } = now.current;
    const on = next.methods.map((m) => m.id);
    if (isOpen && (at.page === "other" ? next.kind !== "other" : next.kind === at.page && on.join() !== at.on.join())) {
      if (flight.current.abort && at.on.length) {
        const { question } = flight.current;
        drop();
        setDraft(question);
        setProblem("You picked something else, so that answer was dropped. Ask again for this one.");
      }
      setHeld(null);
      setInfo(next);
      setContext({ ...at, page: next.kind, on, pair: on.length === 2 ? on : at.pair, methodId: on.length === 1 ? on[0] : null, variant: null, phrase: null });
    }
    // Arrived from a source link, so show the sentence it came from.
    const words = arriving.current;
    if (words) {
      arriving.current = null;
      window.setTimeout(() => {
        const main = document.getElementById("main");
        const range = main && findRange([main], words, true);
        if (!range) return;
        highlight([range]);
        bring(range);
      }, 350);
    }
    return () => {
      if (page.current === next) page.current = PLAIN;
    };
  }, [bring, setContext, drop]);
  const addFigure = useCallback((next: AskFigure) => {
    figures.current.set(next.key, next);
    return () => void (figures.current.get(next.key) === next && figures.current.delete(next.key));
  }, []);

  // Going to another page ends the place, but keeps the conversation.
  const moved = useCallback(() => {
    if (now.current.opened) close("leave");
    else if (!arriving.current) clearMarks();
  }, [close, clearMarks]);

  // Following a link stops the picture and its sound at once. A moving picture
  // also holds up the next page on a slow machine.
  useEffect(() => {
    const leave = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("a[href]") && !e.metaKey && !e.ctrlKey) runningClock()?.pause();
    };
    document.addEventListener("click", leave, true);
    return () => document.removeEventListener("click", leave, true);
  }, []);
  // Speech never outlives the page it came from.
  useEffect(() => {
    const hidden = () => document.hidden && reader.stop();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", reader.stop);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", reader.stop);
      reader.stop();
    };
  }, [reader]);
  useEffect(() => {
    const page = document.documentElement;
    page.toggleAttribute("data-ask-sheet", opened && !wide);
    return () => page.removeAttribute("data-ask-sheet");
  }, [opened, wide]);

  const act = useCallback((action: PageAction, how: "show" | "play" | "solid") => {
    const all = [...figures.current.values()].filter((f) => f.element()?.checkVisibility());
    if (how === "solid") {
      for (const figure of all) {
        const run = figure.solid?.(action);
        if (!run) continue;
        remember();
        run();
        bring(figure.element()!);
        settle(figure);
        return;
      }
      return;
    }
    if (action.type === "row") {
      const row = [...document.querySelectorAll(`[data-row="${action.rowId}"]`)].find((el) => el.checkVisibility());
      if (row) bring(row);
      setShown((s) => s && { ...s, done: true });
      return;
    }
    const figure = figureFor(action);
    if (!figure) return;
    remember();
    if (how === "play" && figure.play) figure.play(action);
    else figure.show(action);
    requestAnimationFrame(() => {
      const element = (figures.current.get(figure.key) ?? figure).element();
      if (element && (!now.current.wide || !inView(element))) bring(element);
    });
    settle(figure);
  }, [bring, figureFor, settle, remember]);

  const source = useCallback((excerpt: Excerpt): boolean => {
    // The guide's own sentence, even when folded away. A caption is not the source.
    const own = excerpt.find.filter((f) => excerpt.text.includes(f));
    const words = own.length ? own : excerpt.find;
    const range = findRange(roots(excerpt.passageId.split(".")[0]), words, true);
    if (!range) {
      arriving.current = words;
      return false;
    }
    highlight([range]);
    requestAnimationFrame(() => bring(range));
    return true;
  }, [roots, bring]);

  const can = useCallback((action: PageAction) => ({
    // Only the figure that is showing the answer. A still drawing has no play.
    play: Boolean((now.current.shown?.figure ? figures.current.get(now.current.shown.figure) : figureFor(action))?.play),
    switches: (now.current.shown?.figure ? figures.current.get(now.current.shown.figure)?.scene().kind : "motion") !== "motion",
    solid: [...figures.current.values()].some((f) => f.element()?.checkVisibility() && f.solid?.(action)),
    show: action.type === "row" || figureFor(action) !== null,
  }), [figureFor]);

  const clear = useCallback(() => {
    drop();
    reader.stop();
    restore();
    forget();
    setExchanges([]);
    setHeld(null);
    setProblem(null);
    setDraft("");
    const { context: at } = now.current;
    setContext({ ...at, methodId: at.on.length === 1 ? at.on[0] : null, variant: null, topic: null, phrase: null, last: undefined, pair: at.on.length === 2 ? at.on : [] });
  }, [drop, restore, setContext, reader, forget]);
  const wipe = useCallback(() => {
    close("leave");
    forget();
    clearMarks();
    setExchanges([]);
    setDraft("");
    setHeld(null);
    setConsent(null);
    setContext(EMPTY);
    picked.current = { methodId: null, variant: null };
    arriving.current = null;
  }, [close, forget, clearMarks, setContext]);
  const widen = useCallback(() => {
    const { context: at } = now.current;
    setContext({ ...at, methodId: at.on.length === 1 ? at.on[0] : null, variant: null, topic: null, phrase: null, last: undefined });
  }, [setContext]);
  const choose = useCallback((choice: Choice, question: string) => void send(choice.question ?? question, choice.context), [send]);

  const findTerm = useCallback((entry: TermEntry, methodId: MethodId | null) => {
    const point = TERM_LABEL[entry.id] ?? entry.id.toLowerCase();
    for (const figure of figures.current.values()) {
      if (!figure.element()?.checkVisibility()) continue;
      const subject = figure.key.startsWith("guide:") ? (figure.key.slice(6) as MethodId) : figure.key === "cycle" ? "cycle" : methodId;
      const base = { name: entry.id, id: `term:${entry.id}`, solid: null, anyVersion: true, explainerId: null, point };
      const tries: PageAction[] = [
        ...(subject ? entry.show.map((stepId): PageAction => ({ ...base, type: "figure", methodId: subject, stepId, targetId: null })) : []),
        ...(TERM_TARGET[entry.id] ?? []).flatMap((targetId): PageAction[] => [...(subject && subject !== "cycle" ? [{ ...base, type: "figure" as const, methodId: subject, stepId: null, targetId }] : []), { type: "part", id: base.id, name: entry.id, targetId }]),
      ];
      const action = tries.find((a) => figure.fit(a));
      if (action)
        return () => {
          figure.show(action);
          requestAnimationFrame(() => {
            const element = (figures.current.get(figure.key) ?? figure).element();
            if (element && !inView(element)) element.scrollIntoView({ block: "center", behavior: scrollBehavior() });
          });
        };
    }
    return null;
  }, []);
  const api = useMemo<AskApi>(() => ({ open, setPage, addFigure, note, findTerm, wipe }), [open, setPage, addFigure, note, findTerm, wipe]);

  return (
    <Api value={api}>
      {/* Words are marked in the page and in the answers alike. */}
      <TermsProvider entries={terms}>
        {children}
        <Suspense fallback={null}>
          <RouteWatch onMove={moved} />
        </Suspense>
        {!opened && <SelectionAsk />}
        <DoubleClickAsk />
        {opened && (
          <AskPanel
            place={wide ? "floating" : "sheet"}
            page={info}
            {...{ anchor, held, consent, decide, context, exchanges, draft, setDraft, pending, problem, shown, status, send, close, act, source, can, clear, widen, choose, notice, level, setLevel, undoable, undo, perform, preview, reader, readAloud, setContext }}
          />
        )}
      </TermsProvider>
    </Api>
  );
}
