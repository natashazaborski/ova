import { careReply, commandReply, compose, prepare, refusePlan, unpublished, withVersions, type AnswerPlan, type Turn } from "./answer";
import { checkCare } from "./care";
import type { Corpus } from "./corpus";
import type { AskReply, AskRequest } from "./types";

export type Planner = (turn: Turn, question: string) => Promise<AnswerPlan>;
export type Loaded = { corpus: Corpus; stage: "draft" | "reviewed" } | null;

/**
 * One question to one answer. Care comes first, then what the library says.
 * The planner may only choose among passages found here. If it is missing,
 * slow, wrong or refused, the local choice stands.
 */
export async function respond(request: AskRequest, loaded: Loaded, planner: Planner | null): Promise<AskReply> {
  const care = checkCare(request.question);
  if (care) return careReply(request, loaded?.stage ?? null, care);
  if (!loaded) return unpublished(request);
  const prepared = prepare(request, loaded.corpus, loaded.stage);
  if ("reply" in prepared) return prepared.reply;
  const { turn, plan } = prepared;
  if (request.mode !== "groq") return compose(plan, turn, "local", false);
  if (!planner) return compose(plan, turn, "local", true);
  try {
    const chosen = await planner(turn, request.question);
    if (refusePlan(chosen, turn) === null) return chosen.kind === "command" ? commandReply(request, loaded.stage, chosen.commandId!) : chosen.kind === "care" ? careReply(request, loaded.stage, "personal", "groq") : compose(withVersions(chosen, turn), turn, "groq", false);
  } catch {
    // Deliberately silent: errors can carry the question or the key.
  }
  return compose(plan, turn, "local", true);
}
