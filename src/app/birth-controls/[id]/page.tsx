import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { MethodArt } from "@/components/art/method-art";
import { DraftBadge, Unpublished } from "@/components/content-status";
import { GlossaryList } from "@/components/glossary-list";
import { Icon } from "@/components/icons";
import { MeasureList } from "@/components/measure-list";
import { hasFigure, MethodFigure } from "@/components/method-figure";
import { ReturnBar } from "@/components/return-bar";
import { Conditions, Deeper, Inline, RichText, WarningList } from "@/components/rich-text";
import { ShowFigure } from "@/components/show-figure";
import { getAnnualMeasures } from "@/lib/content/comparison";
import { compareHref, isMethodId, METHOD_IDS, type MethodId } from "@/lib/content/ids";
import { getLibrary } from "@/lib/content/library";
import { getMethod, getSharedGuidance, getStiNotes, getTermsUsedBy, type SharedKey } from "@/lib/content/selectors";
import { stripBullet } from "@/lib/content/text";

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

/** Shared paragraphs that name this method in Keea's text. */
const SHARED_FOR: Partial<Record<MethodId, SharedKey[]>> = {
  "combined-pill": ["missedUse", "medicines"],
  patch: ["missedUse", "medicines"],
  ring: ["missedUse", "medicines"],
  shot: ["missedUse", "medicines"],
  "mini-pill": ["missedUse", "medicines"],
  implant: ["medicines"],
  emergency: ["medicines"],
  "hormonal-iud": ["medicines"],
  "copper-iud": ["medicines"],
};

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

  const contents = [
    ["cycle", "What might change?"],
    ["how", "How it works"],
    ["help", "When to get help"],
    ["know", "Good to know"],
    ["check", "Who should check first"],
    ["numbers", "The numbers"],
    ["sources", "Sources"],
  ] as const;

  return (
    <>
      <Suspense fallback={null}>
        <ReturnBar />
      </Suspense>
      <article className="wrap pt-6 md:pt-10">
        <DraftBadge stage={stage} />

        <div
          id={at("overview")}
          className="mt-4 grid grid-cols-[minmax(0,1fr)_min(7.5rem,32vw)] items-center gap-x-4 gap-y-5 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:grid-rows-[auto_1fr] md:items-start md:gap-x-12"
        >
          <div className="md:col-start-2">
            <h1 className="title-display">{title}</h1>
          </div>
          <MethodArt id={id} className="aspect-[5/4] w-full rounded-control md:col-start-1 md:row-span-2 md:row-start-1 md:aspect-square md:rounded-card" />
          <div className="col-span-2 md:col-span-1 md:col-start-2">
            <p className="max-w-[38rem] text-lg md:text-xl md:leading-8">{summary}</p>

            <div className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2">
              <ShortList title="Potential benefits" items={pros} noun="benefits" />
              <ShortList title="Trade-offs" items={cons} noun="trade-offs" />
            </div>

            <dl className="mt-6 grid gap-x-10 border-t border-rule sm:grid-cols-2">
              <Fact term="Hormones">{hormoneFieldRaw}</Fact>
              <Fact term="STI protection">{getStiNotes(method).join(". ") || "Not in this draft"}</Fact>
            </dl>

            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
              <Link href={compareHref(id, neighbour?.id)} className="btn btn-primary">
                {neighbour ? `Compare with ${neighbour.displayDraft.title}` : "Compare with another method"}
              </Link>
              <Link href={`/appointment?method=${id}`} className="link-action">
                Save questions for a visit
              </Link>
              <a href={`#${at("help")}`} className="link-action text-warning">
                <Icon name="alert" /> When to get help
              </a>
            </div>
          </div>
        </div>

        <div className="mt-12 grid gap-x-12 md:mt-16 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <nav aria-label="In this guide" className="mb-10 self-start border-y border-rule py-3 lg:sticky lg:top-[calc(var(--header-height)+4.5rem)] lg:mb-0 lg:border-0 lg:py-0">
            <p className="font-semibold text-primary">In this guide</p>
            <ul className="mt-1 grid grid-cols-2 gap-x-4 lg:block">
              {contents.map(([section, label]) => (
                <li key={section}>
                  <a href={`#${at(section)}`} className="inline-flex min-h-11 items-center leading-6 text-action hover:underline">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="max-w-[42rem] space-y-14 md:space-y-16">
            <Section id={at("cycle")} title="What might change?">
              <h3 className="font-heading text-lg font-semibold">Effect on your cycle</h3>
              <RichText markdown={simple.sections["Effect on your cycle"]} className="mt-2 text-lg" />
              <Deeper>
                <RichText markdown={inDepth.sections["Effect on your cycle"]} />
              </Deeper>
            </Section>

            <Section id={at("how")} title="How it works">
              <RichText markdown={inDepth.sections["How it works"]} />
              {hasFigure(id) && (
                <ShowFigure
                  caption={`2D diagram, simplified and not to scale.${stage === "draft" ? " Not yet clinically reviewed." : ""}`}
                >
                  <MethodFigure library={library} method={method} />
                </ShowFigure>
              )}
              <Deeper>
                <DeeperPart title="What happens in your body" markdown={inDepth.sections["What happens in your body"]} />
                <DeeperPart title="Why side effects happen" markdown={inDepth.sections["Why side effects happen"]} />
              </Deeper>
            </Section>

            <section id={at("help")} aria-labelledby={at("help-title")} className="rounded-card border-l-4 border-warning bg-warning-soft p-5 md:p-7">
              <h2 id={at("help-title")} className="title-section flex items-center gap-3 text-warning">
                <Icon name="alert" className="size-7" />
                When to get help
              </h2>
              <p className="mt-3">{getSharedGuidance(library, "emergency")}</p>
            </section>

            <Section id={at("know")} title="Good to know">
              <WarningList markdown={simple.sections["Good to know (warnings)"]} />
              <Deeper label="What “common” and “rare” mean">
                <RichText markdown={getSharedGuidance(library, "frequency")} />
              </Deeper>
              {SHARED_FOR[id]?.map((key) => (
                <p key={key} className="mt-5">
                  {getSharedGuidance(library, key)}
                </p>
              ))}
            </Section>

            <Section id={at("check")} title="Who should check first">
              <Conditions markdown={simple.sections["Who should check first"]} />
            </Section>

            <Section id={at("numbers")} title="The numbers">
              <div className="mb-6 rounded-card bg-surface p-5 md:p-7">
                <p className="font-semibold text-primary">Pregnancies with typical use</p>
                {measures ? (
                  <>
                    <p className="text-[0.9375rem] text-ink-soft">Per 100 users, per year</p>
                    <MeasureList measures={measures} />
                  </>
                ) : (
                  <p className="mt-1">{method.displayDraft.annualTypicalUseRaw} with a yearly figure.</p>
                )}
              </div>
              <RichText markdown={inDepth.sections["The numbers"]} />
            </Section>

            {terms.length > 0 && (
              <Section id={at("words")} title="Words in this guide">
                <GlossaryList terms={terms} />
              </Section>
            )}

            <Section id={at("sources")} title="Sources">
              <RichText markdown={inDepth.sections["Want to read more"]} className="text-base" />
              <dl className="mt-6 grid gap-x-10 border-t border-rule sm:grid-cols-2">
                <Fact term="Clinical reviewer">{method.reviewedBy ?? "Not yet reviewed"}</Fact>
                <Fact term="Review date">{method.reviewedAt ?? "Not yet reviewed"}</Fact>
              </dl>
              <p className="mt-6 text-[0.9375rem] text-ink-soft">
                {getSharedGuidance(library, "sti")} {getSharedGuidance(library, "disclaimer")}
              </p>
            </Section>
          </div>
        </div>
      </article>
    </>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="title-section mb-4">
        {title}
      </h2>
      {children}
    </section>
  );
}

function DeeperPart({ title, markdown }: { title: string; markdown: string }) {
  return (
    <div>
      <h3 className="mb-2 font-semibold">{title}</h3>
      <RichText markdown={markdown} />
    </div>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="border-b border-rule py-3">
      <dt className="text-[0.9375rem] text-ink-soft">{term}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

/** Two points up front, the rest in place. */
function ShortList({ title, items, noun }: { title: string; items: string[]; noun: string }) {
  const [first, more] = [items.slice(0, 2), items.slice(2)];
  const point = (item: string) => (
    <li key={item}>
      <Inline text={stripBullet(item)} />
    </li>
  );
  return (
    <div>
      <h2 className="font-heading text-lg font-semibold">{title}</h2>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 marker:text-action">{first.map(point)}</ul>
      {more.length > 0 && (
        <details className="flex flex-col">
          <summary className="link-action">
            <span className="when-closed">
              See all {items.length} {noun}
            </span>
            <span className="when-open">Show fewer</span>
          </summary>
          <ul className="list-disc space-y-1.5 pl-5 marker:text-action">{more.map(point)}</ul>
        </details>
      )}
    </div>
  );
}
