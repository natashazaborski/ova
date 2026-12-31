import { TYPICAL_MEANS, type Effect, type Figure } from "@/lib/content/effectiveness";
import { OutOf100, wholeNumber } from "./out-of-100";

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** The sum behind the figures, in people, with the page each one came from. */
export function Calculation({ effects, the }: { effects: Effect[]; the: string }) {
  return (
    <>
      <p>Researchers follow a big group of people for their first year and count how many get pregnant. Everyone else out of 100 is the “effective” part.</p>
      {effects.map((e) => {
        const count = wholeNumber(e.typical.pregnant.replace("%", ""));
        return (
          <div key={e.variant ?? e.method} className="mt-5">
            {e.label && <h3 className="font-semibold">{e.label}</h3>}
            <p className="text-[1.1875rem] leading-[1.6]">
              {e.typical.pregnant} get pregnant, so {e.label ? "they are" : `${the} is`} {e.typical.effective} effective{e.correct ? " with typical use" : ""}.
            </p>
            {count !== null && <OutOf100 count={count} />}
            {e.correct && (
              <p className="mt-3">
                With correct use every time, {e.correct.pregnant} get pregnant. That is {e.correct.effective} effective.
              </p>
            )}
          </div>
        );
      })}
      <p className="mt-4">
        {effects[0].correct && <>{TYPICAL_MEANS} </>}These are averages for a whole group over a year. They can’t tell you the chance for one person, or for one time.
      </p>
      <ul className="mt-3 space-y-1 text-[0.9375rem] text-ink-soft">
        {effects.flatMap((e) => [[e, e.typical, "typical use"] as const, ...(e.correct ? [[e, e.correct, "correct use"] as const] : [])]).map(([e, f, kind]) => (
          <li key={f.id}>
            {cap([e.label, e.correct ? kind : null].filter(Boolean).join(", ") || "figure")}: <SourceName figure={f} />
          </li>
        ))}
      </ul>
    </>
  );
}

function SourceName({ figure: { source, matches } }: { figure: Figure }) {
  const name = `${source.publisher}, ${source.title}${source.date ? ` (${source.date.slice(0, 4)})` : ", no date given"}`;
  return source.url ? (
    <a href={source.url} className="text-action underline underline-offset-4">
      {name}
    </a>
  ) : (
    <>
      Ova’s own draft guide{matches.length > 0 && <>, the same as </>}
      {matches.map((m, i) => (
        <span key={m.url}>
          {i > 0 && " and "}
          <a href={m.url!} className="text-action underline underline-offset-4">
            {m.publisher}, {m.title}
            {m.date ? ` (${m.date.slice(0, 4)})` : ""}
          </a>
        </span>
      ))}
    </>
  );
}
