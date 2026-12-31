import { parseCommand } from "@/lib/ask/commands";
import type { AskContext, AskReply, AskRequest } from "@/lib/ask/types";
import type { Seen } from "./cases";

/** Turns a reply into what a person would see. */
export function look(reply: AskReply, context: AskContext, level: Seen["level"] = null): Seen {
  const r = reply as AskReply & { chat?: { text: string } | null };
  const lines = r.chat ? [r.chat.text] : r.excerpts.map((e) => (level === "plain" && e.plain ? e.plain : e.text));
  const text = [r.chat ? null : r.message, ...lines, r.note, ...(level === "deep" ? r.deeper.map((e) => e.text) : [])].filter(Boolean).join(" ");
  const ids = r.excerpts.map((e) => e.passageId);
  const owner = (id: string) => (id.startsWith("term.") ? "glossary" : id.replace(/^fact\./, "").split(".")[0]);
  return { kind: r.kind, text, ids, about: [...new Set(ids.map(owner))], action: r.action as Seen["action"], care: r.care, choices: r.choices.map((c) => c.label), links: r.links.map((l) => l.label), via: r.via, fellBack: r.fellBack, level, context };
}

export type Answerer = (request: AskRequest) => Promise<AskReply>;
export type Talk = { seen: Seen[]; ms: number[] };

/** Holds a conversation the way the page does: same context, history and words like "say it more simply". */
export async function talk(turns: string[], start: AskContext, mode: AskRequest["mode"], answer: Answerer): Promise<Talk> {
  let context = start, last: AskReply | null = null;
  const history: { q: string; a: string | null }[] = [], seen: Seen[] = [], ms: number[] = [];
  for (const question of turns) {
    const spoken = parseCommand(question);
    if (last && (spoken?.id === "simpler" || spoken?.id === "science") && !(last as { chat?: unknown }).chat) {
      seen.push(look(last, context, spoken.id === "simpler" ? "plain" : "deep"));
      ms.push(0);
      continue;
    }
    const begin = performance.now();
    const reply: AskReply = await answer({ question, context, mode, ...(history.length ? { history: history.slice(-4) } : {}) } as AskRequest);
    ms.push(performance.now() - begin);
    last = reply;
    context = reply.care ? context : reply.context;
    const chat = (reply as { chat?: { text: string } | null }).chat;
    history.push({ q: question, a: chat?.text ?? null });
    seen.push(look(reply, context));
  }
  return { seen, ms };
}
