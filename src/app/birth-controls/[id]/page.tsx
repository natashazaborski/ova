import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { MethodArt } from "@/components/art/method-art";
import { AskHere, AskPage } from "@/components/ask/ask-here";
import { DraftBadge, Unpublished } from "@/components/content-status";
import { GuideBar, GuideBarFromUrl } from "@/components/guide-bar";
import { Icon } from "@/components/icons";
import { MeasureList } from "@/components/measure-list";
import { Conditions, Deeper, Inline, RichText, WarningList } from "@/components/rich-text";
import { GuideStage, NarrowFigure, PlayExplanation } from "@/components/visual/guide-figure";
import { Narrative } from "@/components/visual/narrative";
import { ShowTargets } from "@/components/visual/show-target";
import { VisualProvider } from "@/components/visual/visual-context";
import { getAnnualMeasures } from "@/lib/content/comparison";
import { compareHref, isMethodId, METHOD_IDS, type MethodId } from "@/lib/content/ids";
import { getExplainerCaptions, getLibrary } from "@/lib/content/library";
import { resolveTargets } from "@/lib/content/passages";
import { getMethod, getSharedGuidance, getTermsUsedBy } from "@/lib/content/selectors";
import { SHARED_FOR } from "@/lib/content/shared-for";
import type { TopicId } from "@/lib/ask/types";
import { stripBullet } from "@/lib/content/text";
import { resolveExplainersFor } from "@/lib/explainer/captions";

// Every guide is prerendered, so there is no slow data to stream around.
export const instant = false;

export function generateStaticParams() {
  return METHOD_IDS.map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/birth-controls/[id]">): Promise<Metadata> {
  const { id } = await params;
  const method = getLibrary()?.library.methods.find((m) => m.id === id);
  return { title: method?.displayDraft.title ?? "Birth control guide" };
}

const NEIGHBOUR: Partial<Record<MethodId, MethodId>> = {
  "copper-iud": "hormonal-iud",
  "hormonal-iud": "copper-iud",
  "combined-pill": "mini-pill",
  "mini-pill": "combined-pill",
};

export default async function MethodPage({ params }: PageProps<"/birth-controls/[id]">) {
  const { id } = await params;
  if (!isMethodId(id)) notFound();
  const loaded = getLibrary();
  if (!loaded) return <Unpublished title="Birth control guide" />;

  const { library, stage } = loaded;
  const method = getMethod(library, id);
  if (!method) notFound();

  const { title, summary, hormoneFieldRaw, pros, cons } = method.displayDraft;
  const { simple, inDepth } = method;
  const measures = getAnnualMeasures(method);
  const neighbour = NEIGHBOUR[id] ? getMethod(library, NEIGHBOUR[id]) : null;
  const terms = getTermsUsedBy(library, method);
  const at = (section: string) => `${id}-${section}`;
  const sections = (
    [
      ["overview", "Overview"],
      ["how", "How it works"],
      ["cycle", "Changes to your cycle"],
      ["help", "When to get help"],
      ["know", "Good to know"],
      ["check", "Who should check first"],
      ["numbers", "The numbers"],
      ["sources", "Sources"],
    ] as const
  ).map(([section, label]) => ({ id: at(section), label }));
  const narrative = (source: keyof typeof inDepth.sections, className?: string) => (
    <Narrative methodId={id} source={source} markdown={inDepth.sections[source]} terms={terms} className={className} />
  );

  return (
    <VisualProvider methodId={id} title={title} targets={resolveTargets(method)} explainers={resolveExplainersFor(id, getExplainerCaptions(), library)} isDraft={stage === "draft"}>
      <AskPage kind="guide" methods={[{ id, title }]} back="Back to reading" />
      <Suspense fallback={<GuideBar sections={sections} />}>
        <GuideBarFromUrl sections={sections} />
      </Suspense>
      <article data-ask-method={id} className="lg:grid lg:grid-cols-[minmax(0,43fr)_minmax(0,57fr)]">
        <GuideStage />

        <div className="min-w-0 px-[16px] pb-8 md:px-[24px] lg:px-[clamp(40px,5vw,88px)]">
          <div className="mx-auto max-w-[43rem] lg:mx-0">
            <header id={at("overview")} data-ask-topic="what" className="pt-6 md:pt-10 lg:flex lg:min-h-[calc(100dvh-var(--header-height)-49px)] lg:flex-col lg:justify-center lg:py-8">
              <div>
                <DraftBadge stage={stage} />
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 lg:mt-5">
                <h1 className="title-display min-w-0 lg:text-[min(4.75rem,14vw)]!">{title}</h1>
                <MethodArt id={id} className="w-[min(8.5rem,34vw)] shrink-0 lg:hidden" />
              </div>
              <p className="mt-3 text-lg md:text-xl md:leading-8 lg:mt-5">{summary}</p>

              <div className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:mt-8">
                <PointList title="Potential benefits" items={pros} />
                <PointList title="Trade-offs" items={cons} />
              </div>

              <p className="mt-6 text-ink-soft lg:mt-8">
                Hormones: <span className="font-medium text-ink">{hormoneFieldRaw}</span>
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-2 lg:mt-8">
                <Link href={compareHref(id, neighbour?.id)} className="btn btn-primary">
                  {neighbour ? `Compare with ${neighbour.displayDraft.title}` : "Compare with another method"}
                </Link>
                <PlayExplanation />
                <a href={`#${at("help")}`} className="link-action text-warning">
                  <Icon name="alert" /> When to get help
                </a>
                <AskHere id={at("ask-overview")} topic="what" label={title} methodId={id} className="has-[[data-ask-panel]]:w-full" />
              </div>
            </header>

            <div className="mt-16 space-y-20 lg:mt-10 lg:space-y-28">
              <Section id={at("how")} title="How it works" ask={{ methodId: id, topic: "how" }}>
                <NarrowFigure />
                {narrative("How it works", "text-[1.1875rem] leading-[1.65]")}
                <ShowTargets section="how" />
                <Deeper>{narrative("What happens in your body")}</Deeper>
              </Section>

              <Section id={at("cycle")} title="Changes to your cycle" ask={{ methodId: id, topic: "periods" }}>
                <p className="font-display text-[min(2.25rem,9vw)] leading-[1.15] text-primary">{simple.sections["Effect on your cycle"]}</p>
                <h3 className="mt-7 mb-2 text-lg font-semibold">Why side effects happen</h3>
                {narrative("Why side effects happen", "text-[1.1875rem] leading-[1.65]")}
                <ShowTargets section="cycle" />
                <Link href="/anatomy#cycle" className="link-action mt-4">
                  Watch an example cycle
                </Link>
                <Deeper>{narrative("Effect on your cycle")}</Deeper>
              </Section>

              <section id={at("help")} aria-labelledby={at("help-title")} className="border-l-[3px] border-warning pl-5 md:pl-7">
                <h2 id={at("help-title")} className="title-section flex items-center gap-3 text-warning">
                  <Icon name="alert" className="size-7" />
                  When to get help
                </h2>
                <p className="mt-3 text-[1.1875rem] leading-[1.6] font-medium">{getSharedGuidance(library, "emergency")}</p>
              </section>

              <Section id={at("know")} title="Good to know" ask={{ methodId: id, topic: "sideEffects" }}>
                <WarningList markdown={simple.sections["Good to know (warnings)"]} />
                {SHARED_FOR[id]?.map((key) => (
                  <p key={key} className="mt-5">
                    {getSharedGuidance(library, key)}
                  </p>
                ))}
                <Deeper label="What “common” and “rare” mean">
                  <RichText markdown={getSharedGuidance(library, "frequency")} />
                </Deeper>
              </Section>

              <Section id={at("check")} title="Who should check first" ask={{ methodId: id, topic: "eligibility" }}>
                <Conditions markdown={simple.sections["Who should check first"]} />
              </Section>

              <Section id={at("numbers")} title="The numbers" ask={{ methodId: id, topic: "effectiveness" }}>
                {measures ? (
                  <div className="mb-8">
                    <MeasureList measures={measures} />
                    <p className="mt-2 font-semibold text-primary">Pregnancies with typical use</p>
                    <p className="text-ink-soft">Per 100 users, per year</p>
                  </div>
                ) : (
                  <p className="mb-6">Pregnancies with typical use: {method.displayDraft.annualTypicalUseRaw}</p>
                )}
                {narrative("The numbers")}
                <ShowTargets section="numbers" />
              </Section>

              <Section id={at("sources")} title="Sources">
                <RichText markdown={inDepth.sections["Want to read more"]} className="text-base" />
                <p className="mt-6">
                  Clinical reviewer: <span className="font-medium">{method.reviewedBy ?? "Not yet reviewed"}</span>
                  <br />
                  Review date: <span className="font-medium">{method.reviewedAt ?? "Not yet reviewed"}</span>
                </p>
                <p className="mt-4 text-[0.9375rem] text-ink-soft">
                  {getSharedGuidance(library, "sti")} {getSharedGuidance(library, "disclaimer")}
                </p>
                <div className="mt-8 flex flex-wrap gap-x-7 gap-y-1">
                  <Link href={`/appointment?method=${id}`} className="link-action">
                    Save questions for a visit
                  </Link>
                  <Link href="/birth-controls" className="link-action">
                    See all methods
                  </Link>
                </div>
              </Section>
            </div>
          </div>
        </div>
      </article>
    </VisualProvider>
  );
}

function Section({ id, title, ask, children }: { id: string; title: string; ask?: { methodId: MethodId; topic: TopicId }; children: ReactNode }) {
  return (
    <section id={id} data-ask-topic={ask?.topic} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="title-section mb-4">
        {title}
      </h2>
      {children}
      {ask && <AskHere id={`${id}-ask`} topic={ask.topic} label={title} methodId={ask.methodId} className="mt-3" />}
    </section>
  );
}

function PointList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h2 className="text-base font-semibold text-action">{title}</h2>
      <ul className="mt-1.5 space-y-1.5">
        {items.map((item) => (
          <li key={item} className="leading-[1.45]">
            <Inline text={stripBullet(item)} />
          </li>
        ))}
      </ul>
    </div>
  );
}
