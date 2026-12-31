import { careReply, commandReply, compose, prepare, unpublished } from "./answer";
import { checkCare } from "./care";
import type { Corpus } from "./corpus";
import type { Facts } from "./facts";
import { parseCommand } from "./commands";
import { answerFigures } from "./figures";
import { recall } from "./recall";
import { clean, findTopic, plainly } from "./topics";
import type { AskReply, AskRequest } from "./types";
import { faultIn, openTurn, present, type Turn, type Written } from "./write";

export type Writer = (turn: Turn) => Promise<Written>;
export type Loaded = { corpus: Corpus; facts: Facts | null; stage: "draft" | "reviewed" } | null;
/** What happened, for tests and the reliability report. IDs and reasons only, never words. */
export type Trace = { mode: AskRequest["mode"]; care: string | null; subjects: string[]; offered: string[]; used: string[]; check: string | null; action: string | null; why: string | null };

/**
 * One question to one answer. Care comes first, with no model. Then, where
 * it is allowed, a model writes from Ova's facts and the reply is checked
 * here, whoever wrote it. If it is missing, slow, wrong or refused, Ova
 * answers from its own guides and says so.
 */
export async function respond(request: AskRequest, loaded: Loaded, writer: Writer | null, trace?: (t: Trace) => void): Promise<AskReply> {
  const seen: Trace = { mode: request.mode, care: null, subjects: [], offered: [], used: [], check: null, action: null, why: null };
  const done = (reply: AskReply): AskReply => {
    trace?.({ ...seen, care: reply.care, used: reply.excerpts.map((e) => e.passageId), action: reply.action?.id ?? null });
    return reply;
  };
  const care = checkCare(request.question, request.context.methodId);
  if (care) return done(careReply(request, loaded?.stage ?? null, care));
  if (!loaded) return done(unpublished(request));
  const wanted = request.mode === "groq";
  // Figures are looked up and worked out here. No service is asked.
  const known = corpusWords(loaded.corpus), figures = answerFigures({ ...request, question: plainly(request.question, known) }, loaded.corpus, loaded.stage);
  if (figures) return done(figures);
  // A late or missed dose has exact conditions. They are quoted whole, never put another way.
  const slip = wanted && loaded.facts && findTopic(clean(request.question)) === "missed" ? recall({ ...request, question: plainly(request.question, known) }, loaded.corpus, loaded.facts, loaded.stage, "sure") : null;
  if (slip && slip.context.topic === "missed") return done(slip);
  // "How well does it work, and can you feel it?" The figure is looked up. Only the rest is written.
  const parts = wanted ? request.question.split(PARTS).map((p) => p.trim()).filter((p) => p.split(/\s+/).length > 1) : [];
  if (parts.length === 2 && writer && loaded.facts) {
    const at = parts.findIndex((question) => answerFigures({ ...request, question }, loaded.corpus, loaded.stage));
    const figure = at === -1 ? null : answerFigures({ ...request, question: parts[at] }, loaded.corpus, loaded.stage)!;
    if (figure) {
      const other = await respond({ ...request, question: parts[1 - at], context: figure.context }, loaded, writer);
      if (other.kind === "answer" && other.via === "groq" && other.chat && !other.chat.small) {
        const both = at === 0 ? [figure, other] : [other, figure];
        return done({ ...other, about: other.about, chat: { ...other.chat, text: both.map((r) => r.chat!.text).join(" ") }, excerpts: both.flatMap((r) => r.excerpts) });
      }
    }
  }
  // Nothing picked, nothing said yet, and it could be either: asking is better than guessing.
  if (wanted && !request.history?.length && !request.context.methodId) {
    const first = prepare(request, loaded.corpus, loaded.stage);
    if ("reply" in first && first.reply.kind === "clarify" && first.reply.choices.length <= 4 && (/\b(this|that|it|one)\b/i.test(request.question) || first.reply.choices[0].id.startsWith("pair:"))) return done(first.reply);
  }
  if (wanted && writer && loaded.facts) {
    const turn = openTurn(request, loaded.corpus, loaded.facts, loaded.stage);
    seen.subjects = turn.subjects;
    seen.offered = [...turn.offered.values()].map((f) => f.id);
    try {
      const said = await writer(turn);
      // Checked again here, so no writer can skip it.
      seen.check = faultIn(said, turn);
      if (seen.check === null) {
        if (said.kind === "care") return done(careReply(request, loaded.stage, "personal", "groq"));
        if (said.kind === "command") return done(commandReply(request, loaded.stage, said.command!));
        return done(present(said, turn));
      }
      seen.why = "refused";
    } catch {
      // Deliberately silent: errors can carry the question or the key.
      seen.why = "no answer";
    }
  } else if (wanted) seen.why = writer ? "no facts" : "not available";
  // The service could not help, so a near miss gets Ova's plain answer.
  const near = wanted ? answerFigures(request, loaded.corpus, loaded.stage, true) : null;
  return done(near ? { ...near, fellBack: true } : answerLocally(request, loaded, wanted));
}

const corpusWords = (corpus: Corpus) => corpus.passages.flatMap((p) => (p.term ? [p.term, ...p.aliases] : [])).filter((t) => !t.includes(" ")).map((t) => t.toLowerCase());

/** Manners, and nothing else. */
const SMALL_TALK = /^(thanks?( you| u)?|thx|ty|cheers|ok(ay)?|cool|nice|great|got it|hi|hello|hey|bye|goodbye)\b[\s,!.]*(so much|a lot|ova|that helps?|that helped|bye|you|then)?[\s!.]*$/i;
const smallTalk = (request: AskRequest, stage: AskReply["stage"]): AskReply => ({ ...unpublished(request), kind: "answer", stage, message: null, chat: { text: /^(hi|hello|hey)/i.test(request.question.trim()) ? "Hi! What would you like to know?" : "You’re welcome. Ask me anything else you’re wondering about.", next: [], small: true } });

/** "How well does it work, and what are the side effects?" is two questions. Each gets its own answer. */
const PARTS = /\s*[?,]?\s+and (?=(?:what|how|does|do|is|are|can|will|which|why|who)\b)|\?\s+(?=\S)/i;
function answerLocally(typed: AskRequest, loaded: NonNullable<Loaded>, fellBack: boolean): AskReply {
  const parts = typed.question.split(PARTS).filter((p) => p.trim().split(/\s+/).length > 1);
  if (parts.length === 2) {
    const [a, b] = parts.map((question) => ({ ...typed, question: question.trim() }));
    const first = answerFigures(a, loaded.corpus, loaded.stage, true) ?? answerOne(a, loaded, fellBack);
    const second = first.kind === "answer" ? (answerFigures({ ...b, context: first.context }, loaded.corpus, loaded.stage, true) ?? answerOne({ ...b, context: first.context }, loaded, fellBack)) : null;
    if (second?.kind === "answer") {
      const say = (r: AskReply): AskReply["excerpts"] => (r.chat ? r.excerpts.slice(0, 1).map((e) => ({ ...e, text: r.chat!.text })) : r.excerpts);
      return { ...second, fellBack, chat: null, about: first.about, excerpts: [...say(first), ...say(second)], links: [...first.links, ...second.links].slice(0, 2), action: second.action ?? first.action };
    }
  }
  return answerOne(typed, loaded, fellBack);
}

/** Ova's own words, with no service. The same path when a service fails. */
function answerOne(typed: AskRequest, loaded: NonNullable<Loaded>, fellBack: boolean): AskReply {
  const { corpus, facts, stage } = loaded;
  const known = corpusWords(corpus);
  if (SMALL_TALK.test(typed.question.trim())) return { ...smallTalk(typed, stage), fellBack };
  // "Say it more simply" after a written answer, when the service has gone away.
  const again = parseCommand(typed.question)?.id, retell = again === "simpler" || again === "science";
  const request = { ...typed, question: retell ? "How is it?" : plainly(typed.question, known) };
  const prepared = prepare(request, corpus, stage);
  const own = "reply" in prepared ? prepared.reply : compose(prepared.plan, prepared.turn, fellBack);
  // The guides first. Ova's facts help with a word that was pointed at, and where the guides are silent.
  const defined = own.excerpts.some((e) => e.passageId.startsWith("term."));
  const found = facts && (!defined || /\bhere\b/i.test(request.question)) && (own.kind === "unavailable" || own.kind === "answer") ? recall(request, corpus, facts, stage, own.kind === "unavailable" ? "any" : "sure") : null;
  const reply = { ...(found ?? own), fellBack };
  // Not finding it by looking up words is not the same as the guide being silent.
  if (reply.kind === "unavailable") reply.message = fellBack ? "I couldn’t reach the AI helper just now, so I can’t answer that one properly. Try again in a minute, or ask it another way." : "I couldn’t find that, and I won’t guess. Without AI I can only look things up, so try asking it another way.";
  return again === "simpler" ? { ...reply, excerpts: reply.excerpts.map((e) => ({ ...e, text: e.plain ?? e.text })) } : again === "science" ? { ...reply, deep: true } : reply;
}
