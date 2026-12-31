import "server-only";
import Groq from "groq-sdk";
import { draftFor, faultIn, narrower, type Turn, type Written } from "./write";

/** Models that Groq documents as supporting strict structured outputs. The larger one talks better. */
const MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"] as const;
/** One try. Two at most fit in what the page will wait. */
export const TIMEOUT_MS = 4500;
export const TOTAL_MS = 9500;

type Settings = { apiKey: string; /** Writes the answers. */ model: string };
/** For tests and the reliability report. It holds outcomes, never words. */
export type Attempt = { model: string; ms: number; result: "ok" | "refused" | "busy" | "failed"; reason: string | null; /** Tests only. The site never asks for it. */ words?: string };

/**
 * Null means local mode. Groq is held back from every production build,
 * whatever the environment says: the checks for a public pilot (see
 * content/ask-ova.md) are not done. Setting OVA_ASK_MODE=groq on a
 * development machine is how a developer confirms they may use it.
 *
 * GROQ_WRITE_MODEL picks the model that writes. GROQ_MODEL was chosen when a
 * model only picked passages, so it is the one to fall back on.
 */
export function groqSettings(env: NodeJS.ProcessEnv = process.env): Settings | null {
  if (env.NODE_ENV === "production") return null;
  const apiKey = env.GROQ_API_KEY?.trim();
  const model = env.GROQ_WRITE_MODEL?.trim() || MODELS[0];
  if (env.OVA_ASK_MODE?.trim() !== "groq" || !apiKey || !MODELS.some((m) => m === model)) return null;
  return { apiKey, model };
}

/** A model that has used up its allowance is left alone until it says it has room. */
const resting = new Map<string, number>();
export const rested = () => resting.clear();
const free = (model: string) => (resting.get(model) ?? 0) <= Date.now();

/**
 * Asks for an answer and checks it. If the checks refuse it, the model hears
 * why and gets one more go. If one model is busy, the other is tried once.
 * Any other trouble is thrown, never described.
 */
export async function writeWithGroq(turn: Turn, settings: Settings, signal?: AbortSignal, fetcher?: typeof fetch, note?: (attempt: Attempt) => void): Promise<Written> {
  let { messages, schema, read } = draftFor(turn);
  const client = new Groq({ apiKey: settings.apiKey, timeout: TIMEOUT_MS, maxRetries: 0, logLevel: "off", ...(fetcher ? { fetch: fetcher } : {}) });
  const began = Date.now();
  let model = settings.model, extra: typeof messages = [], switched = false, corrected = false;
  if (!free(model)) {
    model = MODELS.find((m) => m !== model)!;
    switched = true;
    // Both are out of room, so there is nothing to wait for.
    if (!free(model)) throw new Error("no answer");
  }
  for (;;) {
    const start = Date.now(), left = TOTAL_MS - (start - began);
    if (left < 1200) break;
    let content: string | null = null;
    const log = (result: Attempt["result"], reason: string | null, words?: string) => note?.({ model, ms: Date.now() - start, result, reason, words });
    try {
      const completion = await client.chat.completions.create(
        {
          model,
          messages: [...messages, ...extra],
          temperature: 0.4,
          max_completion_tokens: 700,
          reasoning_effort: "low",
          include_reasoning: false,
          response_format: { type: "json_schema", json_schema: { name: "ova_reply", strict: true, schema } },
        },
        { signal, timeout: Math.min(TIMEOUT_MS, left) },
      );
      const choice = completion.choices[0];
      content = choice?.finish_reason === "stop" ? choice.message.content : null;
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (status === 429) {
        const wait = Number((error as { headers?: Headers }).headers?.get?.("retry-after"));
        resting.set(model, Date.now() + Math.min(Number.isFinite(wait) && wait > 0 ? wait : 20, 600) * 1000);
      }
      // Groq turned down a reply for its form, such as a missing empty field.
      // The words may be fine, so they get the same checks as any other.
      const nearly = status === 400 ? (error as { error?: { error?: { failed_generation?: unknown } } }).error?.error?.failed_generation : null;
      if (typeof nearly === "string" && nearly) content = nearly;
      else if ((status === undefined || status === 429 || status >= 500) && !switched && !signal?.aborted) {
        // Each model has its own limit, so the other one may have room.
        log("busy", status ? String(status) : "slow");
        model = MODELS.find((m) => m !== model)!;
        switched = true;
        continue;
      } else {
        log("failed", status ? String(status) : "no reply");
        throw new Error("no answer");
      }
    }
    let said: Written | null = null;
    try {
      said = content ? read(content) : null;
    } catch {
      // Not the shape that was asked for. Treated like any other bad reply.
    }
    const fault = said ? faultIn(said, turn) : content === null ? "shape: that was cut off. Keep it short" : "shape: reply in the exact form asked for";
    if (said && !fault) {
      log("ok", null, said.reply);
      return said;
    }
    log("refused", fault, said?.reply);
    if (corrected) break;
    corrected = true;
    // Once more, with only the closest facts in front of it.
    ({ messages, schema, read } = draftFor(narrower(turn, said?.facts.filter((id) => turn.offered.has(id)) ?? [])));
    extra = [...(said ? [{ role: "assistant" as const, content: said.reply }] : []), { role: "user" as const, content: `That broke a rule. ${fault}. Answer the same message again, and keep every rule.` }];
  }
  throw new Error("no answer");
}
