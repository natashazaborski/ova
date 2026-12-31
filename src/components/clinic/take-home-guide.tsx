import type { TakeHome } from "@/lib/handoff/take-home";
import { sourceParts } from "@/lib/handoff/take-home";
import { MethodArt } from "../art/method-art";
import { Icon } from "../icons";
import { Conditions, Inline, RichText, WarningList } from "../rich-text";

/**
 * The handout. The clinician's preview, the page behind the QR code and the
 * printed sheet are all this one component, so they cannot disagree.
 */
export function TakeHomeGuide({ guide, preview = false }: { guide: TakeHome; preview?: boolean }) {
  const pair = guide.methods.length === 2;
  const Title = preview ? "h2" : "h1";
  const Head = preview ? "h3" : "h2";
  const Sub = preview ? "h4" : "h3";
  const both = pair ? "grid gap-x-10 gap-y-6 sm:grid-cols-2 print:grid-cols-2 print:gap-x-6" : "";
  const section = "mt-9 print:mt-4";
  const head = "title-section mb-2 print:mb-1";
  // Word for word the same in both guides, so said once.
  const shared = pair ? guide.methods[0].extra.filter((e) => guide.methods[1].extra.includes(e)) : [];
  return (
    <article className="handout" data-handout={guide.stage}>
      {guide.stage !== "approved" && (
        <p data-handout-flag className="mb-4 inline-flex items-center gap-2 rounded-full border border-warning/50 bg-warning-soft px-3 py-1 font-semibold text-warning">
          <Icon name="alert" className="size-4" /> {guide.stage === "sample" ? "Sample for testing · Not medical information" : "Draft preview · Not clinically reviewed · Cannot be shared"}
        </p>
      )}
      <Title className="title-display">{guide.title}</Title>
      <p className="mt-1 text-ink-soft">{pair ? "A side-by-side summary to take home" : "A summary to take home"}</p>
      {guide.purposeNote && <p className="mt-4 border-l-[3px] border-warning pl-4">{guide.purposeNote}</p>}

      <div className={`mt-6 print:mt-3 ${both}`}>
        {guide.methods.map((m) => (
          <section key={m.key} aria-label={m.title}>
            {m.art && <MethodArt id={m.art} className="h-32 w-auto max-w-full print:h-20" />}
            {pair && <Head className="font-display text-[min(1.875rem,8vw)] leading-tight font-normal">{m.title}</Head>}
            <p className="mt-1 text-lg print:text-[1em]">{m.plain?.summary ?? m.summary}</p>
            {m.plain && (
              <div data-plain className="mt-2 space-y-1.5">
                <p>
                  <span className="font-semibold">How it prevents pregnancy:</span> {m.plain.how}
                </p>
                <p>
                  <span className="font-semibold">What you might like:</span> {m.plain.like}
                </p>
                <p>
                  <span className="font-semibold">What can be tricky:</span> {m.plain.tricky}
                </p>
              </div>
            )}
            <p className="mt-2">
              Hormones: <span className="font-semibold">{m.hormones}</span>
            </p>
            <Sub className="mt-4 font-semibold text-action print:mt-2">Potential benefits</Sub>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {m.benefits.map((b) => (
                <li key={b}>
                  <Inline text={b} />
                </li>
              ))}
            </ul>
            <Sub className="mt-4 font-semibold text-action print:mt-2">Trade-offs</Sub>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {m.tradeoffs.map((t) => (
                <li key={t}>
                  <Inline text={t} />
                </li>
              ))}
            </ul>
            <Sub className="mt-4 font-semibold text-action print:mt-2">Effect on your cycle</Sub>
            <p>{m.cycle}</p>
            {m.effects && (
              <>
                <Sub className="mt-4 font-semibold text-action print:mt-2">How well does it work in the first year?</Sub>
                {m.effects.map((e) => (
                  <p key={e.variant ?? e.method}>
                    {e.label && `${e.label}: `}
                    {e.correct ? `About ${e.typical.effective} effective with typical use, and ${e.correct.effective} with correct use every time.` : `${e.typical.effective[0].toUpperCase()}${e.typical.effective.slice(1)} effective.`} {e.typical.people[0].toUpperCase() + e.typical.people.slice(1)} get pregnant in the first year{e.correct ? " of typical use" : ""}.
                  </p>
                ))}
              </>
            )}
            {!m.effects && m.measures && (
              <>
                <Sub className="mt-4 font-semibold text-action print:mt-2">Pregnancies with typical use</Sub>
                <p>
                  {m.measures.map((x) => (x.label ? `${x.label}: ${x.value}` : x.value)).join(", ")} per 100 users, per year
                </p>
              </>
            )}
            {m.longTerm.map((n) => (
              <p key={n}>{n}</p>
            ))}
          </section>
        ))}
      </div>

      <section className="mt-9 border-l-[4px] border-warning pl-4 print:mt-4">
        <Head className="title-section text-warning">When to get help</Head>
        <p className="mt-1 text-lg font-medium print:text-[1em]">{guide.emergency}</p>
        <p className="mt-2 print:hidden">
          <a className="link-action" href="https://www.ontario.ca/page/your-health">
            Health811 <Icon name="external" className="size-4" />
          </a>
        </p>
      </section>

      <section className={section}>
        <Head className={head}>Good to know</Head>
        <div className={both}>
          {guide.methods.map((m) => (
            <div key={m.key}>
              {pair && <Sub className="mb-1 font-semibold">{m.title}</Sub>}
              <WarningList markdown={m.warnings} />
              {m.extra.filter((e) => !shared.includes(e)).map((e) => (
                <p key={e} className="mt-3">
                  {e}
                </p>
              ))}
            </div>
          ))}
        </div>
        {shared.length > 0 && (
          <div className="mt-4 print:mt-2">
            <Sub className="font-semibold">Both methods</Sub>
            {shared.map((e) => (
              <p key={e} className="mt-1">
                {e}
              </p>
            ))}
          </div>
        )}
        <RichText markdown={guide.frequency} className="mt-4 text-[0.9375rem] text-ink-soft" />
      </section>

      <section className={section}>
        <Head className={head}>Who should check first</Head>
        <div className={both}>
          {guide.methods.map((m) => (
            <div key={m.key}>
              {pair && <Sub className="mb-1 font-semibold">{m.title}</Sub>}
              <Conditions markdown={m.check} />
            </div>
          ))}
        </div>
      </section>

      {guide.questions.length > 0 && (
        <section className={`${section} break-inside-avoid`}>
          <Head className={head}>Questions you could ask</Head>
          <ul className="list-disc space-y-1 pl-5">
            {guide.questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </section>
      )}

      <section className={`${section} text-[0.9375rem]`}>
        <Head className={head}>Sources and review</Head>
        <div className={both}>
          {guide.methods.map((m) => (
            <div key={m.key}>
              {pair && <Sub className="mb-1 font-semibold">{m.title}</Sub>}
              {m.sources && (
                <ul className="list-disc space-y-1 pl-5">
                  {m.sources.map((s) => (
                    <li key={s}>
                      {sourceParts(s).map((part, i) =>
                        part.href && !preview ? (
                          <a key={i} href={part.href} className="text-action underline underline-offset-4">
                            {part.text}
                          </a>
                        ) : (
                          part.text
                        ),
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2">
                Clinical reviewer: {m.reviewer}
                <br />
                Review date: {m.reviewed}
                {m.expires && (
                  <>
                    <br />
                    Check for a newer version after: {m.expires}
                  </>
                )}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-ink-soft">
          {guide.sti} {guide.disclaimer}
        </p>
      </section>
    </article>
  );
}
