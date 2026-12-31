import type { Effect } from "@/lib/content/effectiveness";
import { peopleLine, TYPICAL_MEANS } from "@/lib/content/effectiveness";

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/**
 * How well a method works, said the same way everywhere: what people
 * really get first, then the figure for correct use, then the same thing in
 * people instead of percentages.
 */
export function Effectiveness({ effects, event, id, level = 2 }: { effects: Effect[] | undefined; /** What to say in place of a yearly number, for something used once after sex. */ event?: string[] | null; id: string; level?: 2 | 3 }) {
  const Title = `h${level}` as "h2" | "h3";
  if (event)
    return (
      <section aria-labelledby={id} data-effect="event" className="effect">
        <Title id={id} className="effect-title">How well does it work?</Title>
        {event.map((line) => (
          <p key={line} className="mt-1.5">{line}</p>
        ))}
      </section>
    );
  if (!effects?.length) return null;
  return (
    <section aria-labelledby={id} data-effect={effects[0].method} className="effect">
      <Title id={id} className="effect-title">How well {effects.length > 1 ? "do they" : "does it"} work in the first year?</Title>
      {effects.map((e) => (
        <div key={e.variant ?? e.method} data-effect-kind={e.variant ?? undefined} className="effect-row">
          {e.label && <p className="font-semibold text-primary">{e.label}</p>}
          <EffectNumbers effect={e} />
        </div>
      ))}
      <div className="effect-line">
        <p>{effects.length > 1 ? `With typical use, ${effects.map((e) => `${e.typical.people} get pregnant with ${e.label?.toLowerCase()}`).join(", and ")}, in the first year.` : peopleLine(effects[0])}</p>
      </div>
      {effects[0].correct ? (
        <details className="effect-more">
          <summary>What does using it correctly mean?</summary>
          <p><b>Correct use:</b> {effects[0].means}</p>
          <p><b>Typical use:</b> {TYPICAL_MEANS.replace(/^Typical use is /, "")}</p>
        </details>
      ) : (
        <p className="mt-1.5 text-[0.9375rem] text-ink-soft">{effects[0].means}</p>
      )}
    </section>
  );
}

/** The two figures side by side, each with its own label. */
export function EffectNumbers({ effect: { typical, correct } }: { effect: Effect }) {
  return (
    <dl className="effect-pair">
      <div>
        <dt>{correct ? "With typical use" : "In the first year"}</dt>
        <dd data-figure="typical" className="effect-main" data-long={typical.effective.length > 6 || undefined}>{cap(typical.effective)}</dd>
      </div>
      {correct && (
        <div>
          <dt>With correct use every time</dt>
          <dd data-figure="correct">{cap(correct.effective)}</dd>
        </div>
      )}
    </dl>
  );
}
