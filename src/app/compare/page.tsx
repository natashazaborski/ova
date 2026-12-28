import type { Metadata } from "next";
import { Suspense } from "react";
import { ComparePicker } from "@/components/compare-picker";
import { ComparisonView } from "@/components/comparison-view";
import { DraftBadge, Unpublished } from "@/components/content-status";
import { buildComparison } from "@/lib/content/comparison";
import { getLibrary } from "@/lib/content/library";
import { resolvePair } from "@/lib/content/pair";
import { getCatalogue, getMethod } from "@/lib/content/selectors";
import type { Library } from "@/lib/content/schema";

export const metadata: Metadata = { title: "Compare" };

type Search = PageProps<"/compare">["searchParams"];

export default function ComparePage({ searchParams }: PageProps<"/compare">) {
  const loaded = getLibrary();
  if (!loaded) return <Unpublished title="Compare methods" />;
  return (
    <div className="wrap pt-6 md:pt-10">
      <DraftBadge stage={loaded.stage} />
      <Suspense fallback={<div aria-hidden="true" className="min-h-[80vh]" />}>
        <CompareContent library={loaded.library} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CompareContent({ library, searchParams }: { library: Library; searchParams: Search }) {
  const query = await searchParams;
  const { a, b, problems } = resolvePair(query.a, query.b);
  const change = query.change === "a" || query.change === "b" ? query.change : undefined;
  const comparison = a && b && !change ? buildComparison(library, a, b) : null;
  if (comparison) {
    const row = typeof query.row === "string" ? query.row : undefined;
    return <ComparisonView key={`${a}+${b}`} comparison={comparison} row={row} />;
  }

  return (
    <>
      <h1 className="title-display mt-4 max-w-3xl">Which two would you like to see side by side?</h1>
      <div className="mt-4 mb-7 space-y-2">
        {problems.length === 0 && <p className="text-lg">Choose two methods.</p>}
        {problems.map((p) => (
          <p key={p.kind + (p.kind === "unknown" ? p.value : p.id)} role="status" className="max-w-2xl rounded-control bg-learn px-4 py-3">
            {p.kind === "unknown"
              ? `We couldn’t find a method called “${p.value}”. Choose one below.`
              : `${getMethod(library, p.id)?.displayDraft.title} was picked twice. Choose a second method to compare it with.`}
          </p>
        ))}
      </div>
      <ComparePicker key={`${a}-${b}-${change}`} methods={getCatalogue(library)} a={a} b={b} change={change} />
    </>
  );
}
