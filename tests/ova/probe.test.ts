import { it } from "vitest";
import { respond } from "@/lib/ask/respond";
import { draft } from "./run";
import type { AskContext } from "@/lib/ask/types";
const guide = (m: string | null, on: string[] = m ? [m] : [], extra = {}): AskContext => ({ page: on.length === 2 ? "compare" : m ? "guide" : "other", on, pair: on.length === 2 ? on : [], methodId: m, variant: null, topic: null, phrase: null, ...extra }) as AskContext;
const TALKS: [AskContext, string[]][] = [
  [guide("patch"), ["How effective is the patch at preventing pregnancy?", "as a percentage?", "Does that mean I have a 7% chance every time?", "what about perfect use?", "and as people?", "what about the ring?", "why?"]],
  [guide("patch"), ["If the patch goes on my skin, how can it affect my ovaries?", "What changes in FSH and LH?", "why does that matter?"]],
  [guide("patch"), ["What if I change it two hours late?", "how does that change the percent?"]],
  [guide("hormonal-iud"), ["Does it change my periods?", "Is the copper one the same?", "how effective is it?"]],
  [guide("condoms"), ["how well do they work?", "and used perfectly?", "is that per time?"]],
  [guide("implant"), ["how effective is this", "what about with perfect use", "in percent"]],
  [guide(null), ["which birth control is most effective?", "how effective is the pill?", "how effective is an iud?", "is the shot better than the pill?", "How effective is plan b?"]],
  [guide(null, ["patch", "ring"]), ["which one works better?", "as a percentage", "which is more effective if used perfectly?", "What about cramps?"]],
  [guide("patch"), ["what are the side effects?", "as a percentage?", "how likely am I to get pregnant on this", "whats typical use mean", "what does correct use mean?", "does the patch work if im on antibiotics", "how reliable is it if I weigh 95 kg", "success rate?", "is it 100%?", "why isnt it 100%", "how many people get pregnant", "what if I use it right every time", "over ten years?", "how does it work?"]],
  [guide("combined-pill"), ["What are the odds of getting pregnant on this in one month?", "How effective is the pill if I miss one?", "how effective is it and what are the side effects"]],
];
it("prints", async () => {
  for (const [start, turns] of TALKS) {
    let context = start; const history: { q: string; a: string | null }[] = [];
    console.log("\n=== " + (start.on.join("+") || "home"));
    for (const q of turns) { const r = await respond({ question: q, context, mode: "local", history: history.slice(-4) }, draft, null); const a = r.chat?.text ?? r.message ?? r.excerpts.map((e) => e.text).join(" | "); console.log(`Q ${q}\n   [${r.kind}${r.care ? " " + r.care : ""}${r.chat ? " say" : ""}] ${a}${r.choices.length ? " {" + r.choices.map((c) => c.label).join("; ") + "}" : ""}`); history.push({ q, a: r.chat?.text ?? null }); if (!r.care) context = r.context; }
  }
});
