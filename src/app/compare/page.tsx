import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { MethodArt } from "@/components/art/method-art";
import { AskPage } from "@/components/ask/ask-here";
import { CompareDetails } from "@/components/compare/compare-details";
import { ComparePage } from "@/components/compare/compare-page";
import { ComparePicker } from "@/components/compare-picker";
import { DraftNote, Unpublished } from "@/components/content-status";
import { buildComparison, type Comparison } from "@/lib/content/comparison";
import { effectsOf } from "@/lib/content/effectiveness";
import { compareHref, type MethodId } from "@/lib/content/ids";
import { findTrack, getLibrary, getNumbers, getPlain, type LoadedLibrary } from "@/lib/content/library";
import { resolvePair } from "@/lib/content/pair";
import { pairStory } from "@/lib/content/pairs";
import { getCatalogue, getMethod, getSharedGuidance } from "@/lib/content/selectors";
import { plainCard, titlesOf } from "@/lib/content/words";

export const metadata: Metadata = { title: "Compare" };

type Search = PageProps<"/compare">["searchParams"];

export default function Compare({ searchParams }: PageProps<"/compare">) {
  const loaded = getLibrary();
  if (!loaded) return <Unpublished title="Compare methods" />;
  return (
    <Suspense fallback={<div aria-hidden="true" className="min-h-[90vh]" />}>
      <CompareContent loaded={loaded} searchParams={searchParams} />
    </Suspense>
  );
}

/** Words that could mean two methods. Ask, never guess. */
const FAMILIES: Record<string, { name: string; ids: [MethodId, MethodId] }> = {
  pill: { name: "pill", ids: ["combined-pill", "mini-pill"] },
  iud: { name: "IUD", ids: ["hormonal-iud", "copper-iud"] },
};

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

async function CompareContent({ loaded, searchParams }: { loaded: LoadedLibrary; searchParams: Search }) {
  const { library, stage } = loaded;
  const query = await searchParams;
  const { a, b, problems } = resolvePair(query.a, query.b);
  const plain = getPlain(), titles = titlesOf(library, plain), effects = effectsOf(getNumbers());
  const unclear = (["a", "b"] as const).find((slot) => typeof query[slot] === "string" && query[slot] in FAMILIES);
  if (unclear) {
    const family = FAMILIES[query[unclear] as string], other = unclear === "a" ? one(query.b) : one(query.a);
    const href = (id: MethodId) => `/compare?${new URLSearchParams(unclear === "a" ? { a: id, ...(other ? { b: other } : {}) } : { ...(other ? { a: other } : {}), b: id })}`;
    return (
      <div className="wrap pt-6 md:pt-10">
        <DraftNote stage={stage} />
        <h1 className="title-display mt-4">Which {family.name} do you mean?</h1>
        <p className="mt-3 text-lg">There are two kinds, and they work in different ways.</p>
        <ul className="mt-6 grid max-w-3xl gap-4 sm:grid-cols-2">
          {family.ids.filter((id) => id !== other).map((id) => (
            <li key={id}>
              <Link href={href(id)} className="block h-full rounded-card border-[1.5px] border-control/60 bg-surface p-5 hover:border-action">
                <MethodArt id={id} className="mx-auto w-40" />
                <span className="block text-lg font-bold text-primary">{titles[id]}</span>
                <span className="mt-1 block">{plain?.guides[id].summary ?? getMethod(library, id)!.displayDraft.summary}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const change = query.change === "a" || query.change === "b" ? query.change : undefined;
  const story = a && b && !change && plain ? pairStory(plain, library, a, b, findTrack) : null;
  const comparison = a && b && !change ? buildComparison(library, story?.a ?? a, story?.b ?? b, effects) : null;
  if (comparison && a && b) {
    const details = <CompareDetails comparison={comparison} emergency={getSharedGuidance(library, "emergency")} titles={titles} />;
    if (story)
      return (
        <ComparePage key={story.film.id} story={story} effects={effects} isDraft={stage === "draft"} note={<DraftNote stage={stage} />} part={one(query.part)} row={one(query.row)}>
          {details}
        </ComparePage>
      );
    return (
      <Unlike comparison={{ ...comparison, a: plainCard(comparison.a, plain), b: plainCard(comparison.b, plain), eventOnly: comparison.eventOnly && plainCard(comparison.eventOnly, plain) }} titles={titles} note={<DraftNote stage={stage} />}>
        {details}
      </Unlike>
    );
  }

  return (
    <div className="wrap pt-6 md:pt-10">
      <DraftNote stage={stage} />
      <h1 className="title-display mt-3 max-w-4xl">Which two would you like to see side by side?</h1>
      {problems.map((p) => (
        <p key={p.kind + (p.kind === "unknown" ? p.value : p.id)} role="status" className="mt-4 max-w-2xl border-l-[3px] border-action pl-4">
          {p.kind === "unknown"
            ? `We couldn’t find a method called “${p.value}”. Choose one below.`
            : `${titles[p.id]} was picked twice. Choose a second method to compare it with.`}
        </p>
      ))}
      <div className="mt-6">
        <ComparePicker key={`${a}-${b}-${change}`} methods={getCatalogue(library).map((c) => plainCard(c, plain))} a={a} b={b} change={change} />
      </div>
    </div>
  );
}

/** Emergency contraception, or any pair without a shared story. Facts stay side by side and nothing is ranked. */
function Unlike({ comparison, titles, note, children }: { comparison: Comparison; titles: Record<MethodId, string>; note: ReactNode; children: ReactNode }) {
  const { a, b, eventOnly } = comparison;
  return (
    <div className="wrap">
      <AskPage kind="compare" methods={[a, b].map(({ id }) => ({ id, title: titles[id] }))} back="Back to comparison" />
      <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-x-6 pt-4">
        <Link href={`${compareHref(a.id, b.id)}&change=a`} className="link-action">
          Change methods
        </Link>
        {note}
      </div>
      <h1 className="title-display mt-2 max-w-4xl">
        {titles[a.id]} and {titles[b.id].replace(/^The /, "the ")}
      </h1>
      {eventOnly && (
        <div className="mt-5 max-w-3xl border-l-[4px] border-warning pl-5 text-lg">
          <h2 className="title-section">These two have different purposes</h2>
          <p className="mt-1">{eventOnly.summary} Yearly numbers are left out here, because they don’t compare.</p>
          <Link href="/birth-controls/emergency" className="btn btn-primary mt-3">
            See the emergency guide
          </Link>
        </div>
      )}
      <div className="mt-8 grid grid-cols-2 gap-x-8 gap-y-3">
        {[a, b].map(({ id, summary }) => (
          <div key={id} data-ask-method={id}>
            <MethodArt id={id} className="w-full max-w-[15rem]" />
            <Link href={`/birth-controls/${id}?a=${a.id}&b=${b.id}`} className="link-action">
              {titles[id]} guide
            </Link>
            <p>{summary}</p>
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}
