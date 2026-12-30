"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Doable } from "@/lib/ask/commands";
import { MAX_QUESTION, type AskContext } from "@/lib/ask/types";
import { browserVoice, type VoiceError } from "@/lib/voice/session";
import { runningClock } from "@/lib/explainer/clock";
import type { Reader } from "@/lib/voice/speech";
import { MAX_SECONDS, type Transcript, type VoiceMode } from "@/lib/voice/types";
import { Icon } from "../icons";
import { useVoice } from "./use-voice";

const TROUBLE: Record<VoiceError, string> = {
  denied: "The microphone is blocked for this site. You can allow it in your browser’s settings, or type instead.",
  "no-device": "No microphone was found. You can type instead.",
  "device-busy": "Another app may be using the microphone. Close it and try again, or type instead.",
  "no-answer": "The browser’s microphone question wasn’t answered, so nothing was recorded.",
  unsupported: "This browser can’t record here. You can type instead.",
  recorder: "The recording stopped early and wasn’t sent. Try again, or type instead.",
  offline: "The recording couldn’t be sent. Check your connection, then record again or type.",
  "voice-off": "Voice is switched off. You can type instead.",
  "not-allowed": "Voice isn’t allowed from this page. You can type instead.",
  "bad-audio": "That recording couldn’t be read. Try again, or type instead.",
  "too-long": "That recording was too large. Try a shorter one, or type instead.",
  "no-speech": "No words came through. Try again a little closer, or type instead.",
  busy: "Too many recordings at once. Wait a moment, or type instead.",
  timeout: "Transcribing took too long, so it was stopped. Record again, or type instead.",
  failed: "Transcribing didn’t work this time. Record again, or type instead.",
};

type Heard = Transcript & { /** Where the reader was when they spoke. */ from: AskContext };
/** Spoken before the page had said what it is about: nothing to be confused with. */
const unplaced = (c: AskContext) => c.page === "other" && c.on.length === 0;
const samePlace = (a: AskContext, b: AskContext) => unplaced(a) || a.methodId === b.methodId && a.variant === b.variant && a.on.join() === b.on.join();

type Props = {
  mode: VoiceMode;
  reader: Reader;
  draft: string;
  setDraft: (text: string) => void;
  context: AskContext;
  /** "Patch" or "Patch and Vaginal ring" for a given context. */
  nameOf: (context: AskContext) => string;
  setContext: (context: AskContext) => void;
  placeholder: string;
  fallback: string;
  describedBy: string;
  busy: boolean;
  onSend: (text: string, agreed: string | null) => void;
  preview: (text: string) => Doable | null;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
};

/**
 * One box for typing and talking. Speech only ever fills the box. Nothing is
 * asked, and nothing on the page moves, until the visitor presses the button.
 */
export function AskComposer({ mode, reader, draft, setDraft, context, nameOf, setContext, placeholder, fallback, describedBy, busy, onSend, preview, inputRef }: Props) {
  const id = useId();
  const mic = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [heard, setHeard] = useState<Heard | null>(null);
  /** Words waiting because the box already has some. */
  const [waiting, setWaiting] = useState<Heard | null>(null);
  const spokenFrom = useRef(context);
  const place = (words: Heard, text: string) => {
    setWaiting(null);
    setHeard(words);
    setDraft(text.slice(0, MAX_QUESTION));
    requestAnimationFrame(() => {
      const box = inputRef.current;
      box?.focus({ preventScroll: true });
      box?.setSelectionRange(box.value.length, box.value.length);
    });
  };
  const { session, state } = useVoice(mode, (transcript) => {
    const words = { ...transcript, from: spokenFrom.current };
    if (draft.trim()) setWaiting(words);
    else place(words, transcript.text);
  });
  const { step } = state;
  const live = step !== "idle";

  // Keep the keyboard where the controls are as they change.
  const last = useRef(step);
  useEffect(() => {
    if (last.current === step) return;
    const was = last.current;
    last.current = step;
    if (step !== "idle") bar.current?.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
    else if (was !== "sending") (mic.current ?? inputRef.current)?.focus({ preventScroll: true });
  }, [step, inputRef]);

  const record = () => {
    // Never let the page's own voice into the microphone.
    runningClock()?.pause();
    reader.stop();
    spokenFrom.current = context;
    setWaiting(null);
    session.begin();
  };
  const type = () => {
    session.discard();
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  };
  const moved = heard !== null && draft.trim() !== "" && !samePlace(heard.from, context);
  const planned = draft.trim() ? preview(draft) : null;
  const text = draft.trim() || fallback;
  // Say exactly what the button does whenever it is more than asking.
  const named = planned && !["simpler", "science", "read", "return", "back"].includes(planned.id) ? planned.label : heard && draft.trim() ? "Ask" : null;

  if (live)
    return (
      <div ref={bar} data-voice={step} role="group" aria-label="Voice question" onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        // The first Escape ends the recording, not the whole conversation.
        e.stopPropagation();
        session.discard();
      }} className="mt-2 rounded-[22px] border-[1.5px] border-action/50 bg-surface p-3 pl-4">
        <p role="status" className="sr-only">
          {step === "recording" ? "Recording" : step === "sending" ? "Turning your recording into text" : step === "held" ? "Recording stopped" : ""}
        </p>
        {mode === "mock" && <p className="mb-1 text-sm font-semibold text-warning">Practice mode: sample phrases, no microphone, nothing sent to Groq.</p>}
        {step === "intro" && (
          <>
            <p>{mode === "mock" ? "Practice mode plays the part of a recording. " : "Your recording will be sent to Groq for transcription. "}You can edit the text before asking Ova. Leave out names and personal details.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button data-first type="button" onClick={session.accept} className="btn btn-primary px-[20px]!">
                <Icon name="mic" /> Use microphone
              </button>
              <button type="button" onClick={type} className="btn btn-quiet px-[20px]!">
                Type instead
              </button>
            </div>
          </>
        )}
        {step === "asking" && (
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <p>Waiting for your browser’s permission…</p>
            <button data-first type="button" onClick={session.discard} className="btn btn-quiet px-[20px]!">
              Cancel
            </button>
          </div>
        )}
        {state.step === "recording" && (
          <>
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="voice-dot shrink-0" />
              <span className="font-semibold">Recording</span>
              <span className="tabular-nums" aria-hidden="true">
                0:{String(state.seconds).padStart(2, "0")} <span className="text-ink-soft">of 0:{MAX_SECONDS}</span>
              </span>
              {state.level !== null && (
                <span aria-hidden="true" className="h-[6px] min-w-0 flex-1 overflow-hidden rounded-full bg-primary/12">
                  <span className="voice-level block h-full origin-left rounded-full bg-action" style={{ transform: `scaleX(${state.level})` }} />
                </span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button data-first type="button" onClick={session.finish} className="btn btn-primary px-[20px]!">
                <Icon name="stop" /> Stop and transcribe
              </button>
              <button type="button" onClick={session.discard} className="btn btn-quiet px-[20px]!">
                Discard
              </button>
            </div>
            {mode === "groq" && <p className="mt-1.5 text-sm text-ink-soft">Goes to Groq when you stop. Discard sends nothing.</p>}
          </>
        )}
        {state.step === "held" && (
          <>
            <p>{state.reason === "limit" ? `That’s the ${MAX_SECONDS}-second limit. Nothing has been sent yet.` : "Ova couldn’t hear anything in that recording. Nothing has been sent."}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {state.reason === "quiet" && (
                <button data-first type="button" onClick={record} className="btn btn-primary px-[20px]!">
                  <Icon name="mic" /> Try again
                </button>
              )}
              <button data-first={state.reason === "limit" || undefined} type="button" onClick={session.sendHeld} className={`btn px-[20px]! ${state.reason === "limit" ? "btn-primary" : "btn-quiet"}`}>
                Transcribe{state.reason === "quiet" ? " anyway" : ""}
              </button>
              <button type="button" onClick={session.discard} className="btn btn-quiet px-[20px]!">
                Discard
              </button>
            </div>
          </>
        )}
        {step === "sending" && (
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <p>Turning it into text…</p>
            <button data-first type="button" onClick={session.discard} className="btn btn-quiet px-[20px]!">
              Cancel
            </button>
          </div>
        )}
        {state.step === "error" && (
          <>
            <p role="alert">{TROUBLE[state.code]}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {!["unsupported", "voice-off", "not-allowed"].includes(state.code) && (
                <button data-first type="button" onClick={record} className="btn btn-primary px-[20px]!">
                  <Icon name="mic" /> Try again
                </button>
              )}
              <button data-first={["unsupported", "voice-off", "not-allowed"].includes(state.code) || undefined} type="button" onClick={type} className="btn btn-quiet px-[20px]!">
                Type instead
              </button>
            </div>
          </>
        )}
      </div>
    );

  return (
    <form
      className="mt-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy || moved || !text) return;
        onSend(text, planned?.key ?? null);
        setHeard(null);
      }}
    >
      {waiting && (
        <div role="group" aria-label="What Ova heard" className="mb-2 rounded-control bg-learn px-4 py-2">
          <p>
            Ova heard: <span className="font-semibold">“{waiting.text}”</span>
          </p>
          <p className="text-[0.9375rem]">You already have words in the box.</p>
          <div className="flex flex-wrap gap-x-5">
            <button type="button" onClick={() => place(waiting, waiting.text)} className="link-action">
              Replace them
            </button>
            <button type="button" onClick={() => place(waiting, `${draft.trim()} ${waiting.text}`)} className="link-action">
              Add to them
            </button>
            <button type="button" onClick={() => setWaiting(null)} className="link-action">
              Keep mine
            </button>
          </div>
        </div>
      )}
      <label htmlFor={`${id}-q`} className="sr-only">
        Your question
      </label>
      <div className="flex flex-wrap items-end justify-end gap-[6px] rounded-[22px] border-[1.5px] border-control bg-surface p-[5px] pl-4 has-[textarea:focus-visible]:border-action has-[textarea:focus-visible]:outline-[3px] has-[textarea:focus-visible]:outline-offset-2 has-[textarea:focus-visible]:outline-action has-[textarea:focus-visible]:outline-solid">
        <textarea
          ref={inputRef}
          id={`${id}-q`}
          rows={1}
          value={draft}
          maxLength={MAX_QUESTION}
          onChange={(e) => {
            setDraft(e.target.value);
            if (!e.target.value) setHeard(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }}
          placeholder={placeholder}
          aria-describedby={`${describedBy}${heard ? ` ${id}-heard` : ""}`}
          autoComplete="off"
          enterKeyHint="send"
          className="field-sizing-content max-h-32 min-h-[44px] min-w-[min(9rem,50%)] flex-1 resize-none bg-transparent py-[9px] leading-[1.5] outline-none!"
        />
        {mode !== "off" && (
          <button ref={mic} type="button" onClick={record} aria-label={heard ? "Record again" : "Ask by voice"} title={heard ? "Record again" : "Ask by voice"} className="grid size-[44px] shrink-0 place-items-center rounded-full text-action transition-colors hover:bg-selected">
            <Icon name="mic" className="size-[22px]" />
          </button>
        )}
        <button type="submit" aria-label={named ?? "Ask"} disabled={busy || moved || !text} className={`flex h-[44px] max-w-full shrink-0 items-center justify-center rounded-full bg-primary text-white transition-colors hover:bg-primary-hover disabled:bg-primary/35 ${named ? "px-5 font-semibold" : "w-[44px]"}`}>
          {named ? <span className="truncate">{named}</span> : <Icon name="up" />}
        </button>
      </div>
      {heard && draft.trim() && !moved && (
        <p id={`${id}-heard`} role="status" className="mt-1.5 text-[0.9375rem]">
          {heard.unsure ? "Ova isn’t sure it heard that right. " : ""}Check the words, then press {named ? `“${named}”` : "Ask"}.{" "}
          <button
            type="button"
            onClick={() => {
              setHeard(null);
              setDraft("");
              inputRef.current?.focus({ preventScroll: true });
            }}
            className="inline-flex min-h-[32px] items-center font-medium text-action underline underline-offset-4"
          >
            Discard
          </button>
          {heard.sample && <span className="text-ink-soft"> {heard.sample}</span>}
        </p>
      )}
      {moved && heard && (
        <div role="alert" className="mt-2 border-l-[3px] border-action pl-4">
          <p>The page changed while you were speaking. Which did you mean?</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {[context, heard.from].filter((c, i) => i === 0 || c.on.join() === context.on.join()).map((c, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setHeard({ ...heard, from: c });
                  setContext({ ...context, methodId: c.methodId, variant: c.variant });
                  inputRef.current?.focus({ preventScroll: true });
                }}
                className="btn btn-quiet px-4! py-1.5!"
              >
                {nameOf(c)}
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}

export const voiceReady = (mode: VoiceMode) => mode === "mock" || (mode === "groq" && browserVoice.supported());
