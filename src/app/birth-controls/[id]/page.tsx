import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { AskPage } from "@/components/ask/ask-here";
import { CareLinks } from "@/components/care-links";
import { DraftNote, Unpublished } from "@/components/content-status";
import { BackLink, BackLinkFromUrl } from "@/components/back-link";
import { Icon } from "@/components/icons";
import { MeasureList } from "@/components/measure-list";
import { OutOf100, wholeNumber } from "@/components/out-of-100";
import { Conditions, RichText, WarningList } from "@/components/rich-text";
import { Terms } from "@/components/terms/terms";
import { GuideFigure } from "@/components/visual/guide-figure";
import { Narrative } from "@/components/visual/narrative";
import { Science, ScienceSwitch } from "@/components/visual/science";
import { VisualProvider } from "@/components/visual/visual-context";
import { WarningSigns } from "@/components/warning-signs";
import type { TopicId } from "@/lib/ask/types";
import { getAnnualMeasures } from "@/lib/content/comparison";
import { compareHref, isMethodId, METHOD_IDS } from "@/lib/content/ids";
import { getExplainers, getLibrary, getPlain } from "@/lib/content/library";
import { resolveTargets } from "@/lib/content/passages";
import { getMethod, getSharedGuidance } from "@/lib/content/selectors";
import { SHARED_FOR } from "@/lib/content/shared-for";
import { guideWords, inEverydayWords } from "@/lib/content/words";

// Every guide is prerendered, so there is no slow data to stream around.
export const instant = false;

export function generateStaticParams() {
  return METHOD_IDS.map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/birth-controls/[id]">): Promise<Metadata> {
  const { id } = await params;
  const method = getLibrary()?.library.methods.find((m) => m.id === id);
  return { title: method ? guideWords(method, getPlain()).title : "Birth control guide" };
}

export default async function MethodPage({ params }: PageProps<"/birth-controls/[id]">) {
  const { id } = await params;
  if (!isMethodId(id)) notFound();
  const loaded = getLibrary();
  if (!loaded) return <Unpublished title="Birth control guide" />;

  const { library, stage } = loaded;
  const method = getMethod(library, id);
  if (!method) notFound();

  const plain = getPlain(), words = guideWords(method, plain);
  const { simple, inDepth } = method;
  const measures = getAnnualMeasures(method), everyday = inEverydayWords(method);
  const other = words.compareWith && plain?.guides[words.compareWith];
  const at = (section: string) => `${id}-${section}`;
  const full = (source: keyof typeof inDepth.sections) => <Narrative methodId={id} source={source} markdown={inDepth.sections[source]} />;

  return (
    <VisualProvider methodId={id} title={words.title} targets={resolveTargets(method)} explainers={getExplainers(id, library)} isDraft={stage === "draft"}>
      <AskPage kind="guide" methods={[{ id, title: words.title }]} back="Back to reading" />
      <article data-ask-method={id} className="wrap">
        <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-x-6 pt-2 md:pt-4">
          <Suspense fallback={<BackLink />}>
            <BackLinkFromUrl />
          </Suspense>
          <DraftNote stage={stage} />
        </div>

        <header id={at("overview")} data-ask-topic="what" className="guide-top">
          <div className="guide-name">
            <h1 className="title-display">{words.title}</h1>
            <p className="guide-summary">
              <Terms text={words.summary} />
            </p>
          </div>
          <div className="guide-figure">
            <GuideFigure />
          </div>
          <div className="guide-points">
            <Point kind="plus" title="What you might like" text={words.like} />
            <Point kind="minus" title="What can be tricky" text={words.tricky} />
            <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
              {id === "emergency" ? (
                <a href="https://www.ontario.ca/page/your-health" className="btn btn-primary btn-big">
                  Talk to Health811 now <Icon name="external" />
                </a>
              ) : (
                <Link href={compareHref(id, words.compareWith)} className="btn btn-primary btn-big">
                  {other ? `Compare with ${other.the}` : "Compare with another method"} <Icon name="arrow" />
                </Link>
              )}
              <a href={`#${at("help")}`} className="link-action no-underline! hover:underline!">
                Risks and when to get help
              </a>
            </div>
          </div>
        </header>

        <div className="guide-body">
          <Section id={at("how")} title="How does it prevent pregnancy?" topic="how">
            <p className="text-[1.1875rem] leading-[1.6]">
              <Terms text={words.how} />
            </p>
            <ScienceSwitch />
            <Science>{full("How it works")}</Science>
            <Science title="What happens in your body">{full("What happens in your body")}</Science>
          </Section>

          <Section id={at("use")} title="What it’s like to use" topic="benefits">
            <ul className="plain-list">
              {words.use.map((line) => (
                <li key={line}>
                  <Terms text={line} />
                </li>
              ))}
            </ul>
          </Section>

          <Section id={at("cycle")} title="What might change with your periods" topic="periods">
            <p>
              <Terms text={words.periods} />
            </p>
            <Link href="/anatomy#cycle" className="link-action mt-2">
              Watch an example cycle
            </Link>
            <Science title="Changes to your cycle">{full("Effect on your cycle")}</Science>
            <Science title="Why side effects happen">{full("Why side effects happen")}</Science>
          </Section>

          <section id={at("help")} data-ask-topic="sideEffects" aria-labelledby={at("help-title")}>
            <div className="rounded-card border-l-[5px] border-warning bg-warning-soft px-5 py-5 md:px-7">
              <h2 id={at("help-title")} className="title-section flex items-center gap-3 text-warning">
                <Icon name="alert" className="size-7" /> Risks and when to get help
              </h2>
              <WarningSigns text={getSharedGuidance(library, "emergency")} />
              <div className="mt-1 flex flex-wrap gap-x-7">
                <a href="tel:911" className="link-action text-warning">
                  Call 911
                </a>
                <CareLinks inline />
              </div>
            </div>
            <h3 id={at("know")} className="mt-8 mb-3 text-lg font-semibold">
              Side effects and risks
            </h3>
            <WarningList markdown={simple.sections["Good to know (warnings)"]} />
            <details className="deeper mt-4">
              <summary className="link-action">What “common” and “rare” mean</summary>
              <RichText markdown={getSharedGuidance(library, "frequency")} className="mt-1" />
            </details>
            {SHARED_FOR[id]?.map((key) => (
              <p key={key} className="mt-5">
                <Terms text={getSharedGuidance(library, key)} />
              </p>
            ))}
          </section>

          <Section id={at("check")} title="Who should check first" topic="eligibility">
            <Conditions markdown={simple.sections["Who should check first"]} />
          </Section>

          <Section id={at("numbers")} title="How well does it work?" topic="effectiveness">
            {everyday && measures ? (
              <>
                {everyday.map((line, i) => {
                  const whole = wholeNumber(measures[i].value);
                  return (
                    <div key={line} className="mb-4">
                      <p className="text-[1.1875rem] leading-[1.6]">{line}</p>
                      {whole !== null && <OutOf100 count={whole} />}
                    </div>
                  );
                })}
                <p className="text-ink-soft">That counts everyday use, when people sometimes make mistakes.</p>
                <Science title="Pregnancies with typical use, per 100 users, per year">
                  <MeasureList measures={measures} />
                </Science>
              </>
            ) : (
              <p>This is for use after sex, not all year long. So there’s no yearly number to compare.</p>
            )}
            <Science title="The numbers">{full("The numbers")}</Science>
          </Section>

          <Section id={at("sources")} title="Sources">
            <RichText markdown={inDepth.sections["Want to read more"]} className="text-base" />
            <p className="mt-5">
              Clinical reviewer: <span className="font-medium">{method.reviewedBy ?? "Not yet reviewed"}</span>
              <br />
              Review date: <span className="font-medium">{method.reviewedAt ?? "Not yet reviewed"}</span>
            </p>
            <p className="mt-3 text-[0.9375rem] text-ink-soft">
              {getSharedGuidance(library, "sti")} {getSharedGuidance(library, "disclaimer")}
            </p>
            <Link href={`/appointment?method=${id}`} className="link-action mt-4">
              Save questions for a visit
            </Link>
          </Section>
        </div>
      </article>
    </VisualProvider>
  );
}

function Section({ id, title, topic, children }: { id: string; title: string; topic?: TopicId; children: ReactNode }) {
  return (
    <section id={id} data-ask-topic={topic} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="title-section mb-3">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Point({ kind, title, text }: { kind: "plus" | "minus"; title: string; text: string }) {
  return (
    <div className="flex gap-[14px]">
      <span className={`mt-0.5 grid size-[28px] shrink-0 place-items-center rounded-full ${kind === "plus" ? "bg-[#dcefe9] text-action" : "bg-[#f9e0da] text-[#a13f2d]"}`}>
        <Icon name={kind} className="size-[18px] [stroke-width:2.500]" />
      </span>
      <div>
        <h2 className="text-[1.0625rem] font-bold">{title}</h2>
        <p className="mt-0.5">
          <Terms text={text} />
        </p>
      </div>
    </div>
  );
}
