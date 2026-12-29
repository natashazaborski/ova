import "server-only";
import Groq from "groq-sdk";
import type { AnswerPlan, Turn } from "./answer";
import { planRequest } from "./plan-request";

/** Models that Groq documents as supporting strict structured outputs. */
const STRICT_MODELS = new Set(["openai/gpt-oss-20b", "openai/gpt-oss-120b"]);
const DEFAULT_MODEL = "openai/gpt-oss-20b";
export const TIMEOUT_MS = 4500;

type Settings = { apiKey: string; model: string };

/**
 * Null means local mode. Groq is held back from every production build in
 * this milestone, whatever the environment says: the checks for a public
 * pilot (see content/ask-ova.md) are not done.
 */
export function groqSettings(env: NodeJS.ProcessEnv = process.env): Settings | null {
  if (env.NODE_ENV === "production") return null;
  const apiKey = env.GROQ_API_KEY?.trim();
  const model = env.GROQ_MODEL?.trim() || DEFAULT_MODEL;
  if (env.OVA_ASK_MODE?.trim() !== "groq" || !apiKey || !STRICT_MODELS.has(model)) return null;
  return { apiKey, model };
}

/** One short, non-streaming request. Any trouble is thrown, never described. */
export async function planWithGroq(turn: Turn, question: string, settings: Settings, signal?: AbortSignal, fetcher?: typeof fetch): Promise<AnswerPlan> {
  const { system, user, schema, read } = planRequest(turn, question);
  const client = new Groq({ apiKey: settings.apiKey, timeout: TIMEOUT_MS, maxRetries: 0, logLevel: "off", ...(fetcher ? { fetch: fetcher } : {}) });
  const completion = await client.chat.completions.create(
    {
      model: settings.model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0,
      max_completion_tokens: 700,
      reasoning_effort: "low",
      include_reasoning: false,
      response_format: { type: "json_schema", json_schema: { name: "answer_plan", strict: true, schema } },
    },
    { signal },
  );
  const choice = completion.choices[0];
  if (choice?.finish_reason !== "stop" || !choice.message.content) throw new Error("no plan");
  return read(choice.message.content);
}
