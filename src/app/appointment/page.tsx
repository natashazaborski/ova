import type { Metadata } from "next";
import { Suspense } from "react";
import { DraftNote } from "@/components/content-status";
import { VisitPlanner, VisitPlannerFromUrl } from "@/components/visit-planner";
import { getLibrary, getPlain } from "@/lib/content/library";
import { plainCard } from "@/lib/content/words";
import { getCatalogue } from "@/lib/content/selectors";

export const metadata: Metadata = { title: "Questions for a visit" };

export default function AppointmentPage() {
  const loaded = getLibrary();
  const methods = loaded ? getCatalogue(loaded.library).map((c) => plainCard(c, getPlain())).map(({ id, title }) => ({ id, title })) : [];
  return (
    <div className="wrap pt-8 md:pt-14">
      {loaded && (
        <div data-print="hide">
          <DraftNote stage={loaded.stage} />
        </div>
      )}
      <h1 className="title-display mt-4 max-w-3xl">Questions for your visit</h1>
      <p data-print="hide" className="mt-3 mb-10 max-w-2xl text-lg">
        Build a short list to bring with you.
      </p>
      <Suspense fallback={<VisitPlanner methods={methods} />}>
        <VisitPlannerFromUrl methods={methods} />
      </Suspense>
    </div>
  );
}
