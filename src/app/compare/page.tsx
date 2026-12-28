import type { Metadata } from "next";
import { Suspense } from "react";
import type { CompareSide } from "@/components/compare-experience";
import { ComparePicker } from "@/components/compare-picker";
import { ComparisonView } from "@/components/comparison-view";
import { DraftBadge, Unpublished } from "@/components/content-status";
import { buildComparison } from "@/lib/content/comparison";
import type { MethodId } from "@/lib/content/ids";
import { getExplainerCaptions, getLibrary, type LoadedLibrary } from "@/lib/content/library";
import { resolvePair } from "@/lib/content/pair";
import { resolveTargets } from "@/lib/content/passages";
import { getCatalogue, getMethod, toCard } from "@/lib/content/selectors";
import type { Library } from "@/lib/content/schema";
import { resolveExplainersFor } from "@/lib/explainer/captions";

export const metadata: Metadata = { title: "Compare" };

type Search = PageProps<"/compare">["searchParams"];

export default function ComparePage({ searchParams }: PageProps<"/compare">) {
  const loaded = getLibrary();
  if (!loaded) return <Unpublished title="Compare methods" />;
  return (
    <Suspense fallback={<div aria-hidden="true" className="min-h-[90vh]" />}>
      <CompareContent loaded={loaded} searchParams={searchParams} />
    </Suspense>
  );
}

function toSide(library: Library, id: MethodId): CompareSide {
  const method = getMethod(library, id)!;
  return {
    card: toCard(method),
    pros: method.displayDraft.pros,
    cons: method.displayDraft.cons,
    targets: resolveTargets(method),
    explainers: resolveExplainersFor(id, getExplainerCaptions(), library),
    cycle: method.simple.sections["Effect on your cycle"],
    deviceScience: method.inDepth.sections["What happens in your body"],
    cycleDetail: method.inDepth.sections["Effect on your cycle"],
  };
}

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

async function CompareContent({ loaded, searchParams }: { loaded: LoadedLibrary; searchParams: Search }) {
  const { library, stage } = loaded;
  const query = await searchParams;
  const { a, b, problems } = resolvePair(query.a, query.b);
  const change = query.change === "a" || query.change === "b" ? query.change : undefined;
  const comparison = a && b && !change ? buildComparison(library, a, b) : null;
  if (comparison && a && b) {
    return (
      <ComparisonView
        key={`${a}+${b}`}
        comparison={comparison}
        sides={[toSide(library, a), toSide(library, b)]}
        isDraft={stage === "draft"}
        badge={<DraftBadge stage={stage} />}
        topic={one(query.topic)}
        show={one(query.show)}
        mode={one(query.mode)}
        who={one(query.who)}
        how={one(query.how)}
        row={one(query.row)}
      />
    );
  }

  return (
    <div className="wrap pt-6 md:pt-10">
      <DraftBadge stage={stage} />
      <h1 className="title-display mt-4 max-w-4xl">Which two would you like to see side by side?</h1>
      {problems.map((p) => (
        <p key={p.kind + (p.kind === "unknown" ? p.value : p.id)} role="status" className="mt-4 max-w-2xl border-l-[3px] border-action pl-4">
          {p.kind === "unknown"
            ? `We couldn’t find a method called “${p.value}”. Choose one below.`
            : `${getMethod(library, p.id)?.displayDraft.title} was picked twice. Choose a second method to compare it with.`}
        </p>
      ))}
      <div className="mt-6">
        <ComparePicker key={`${a}-${b}-${change}`} methods={getCatalogue(library)} a={a} b={b} change={change} />
      </div>
    </div>
  );
}
