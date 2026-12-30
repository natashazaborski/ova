import Link from "next/link";
import type { LoadedLibrary } from "@/lib/content/library";
import { CareLinks } from "./care-links";
import { Icon } from "./icons";

export function DraftBadge({ stage }: { stage: LoadedLibrary["stage"] }) {
  if (stage !== "draft") return null;
  return (
    <p className="inline-flex items-center gap-2 rounded-full border border-warning/50 bg-warning-soft px-3 py-1 text-sm leading-5 font-semibold text-warning">
      <Icon name="alert" className="size-4" />
      Draft · Not clinically reviewed
    </p>
  );
}

/** The same notice in one quiet line, always on screen with the title. */
export function DraftNote({ stage }: { stage: LoadedLibrary["stage"] }) {
  if (stage !== "draft") return null;
  return <p className="text-[0.9375rem] font-medium text-ink-soft">Draft for clinical review</p>;
}

/** Shown wherever this environment has no content it is allowed to show. */
export function Unpublished({ title }: { title: string }) {
  return (
    <div className="wrap py-14 md:py-24">
      <div className="max-w-2xl">
        <h1 className="title-display">{title}</h1>
        <p className="mt-6 text-lg">
          This page isn’t published yet. Ova’s guides go online only after a licensed clinician has reviewed them.
        </p>
        <p className="mt-4 text-lg">If you need care or advice now, these Ontario services can help.</p>
        <div className="mt-2">
          <CareLinks />
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/appointment" className="btn btn-primary">
            Prepare questions for a visit
          </Link>
          <Link href="/" className="btn btn-quiet">
            Back to the start
          </Link>
        </div>
        {process.env.NODE_ENV === "development" && (
          <p className="mt-10 rounded-control bg-learn p-4 text-base">
            Developer note: add <code>content/drafts/Ova-Content-Draft.json</code> to preview the draft guides.
          </p>
        )}
      </div>
    </div>
  );
}
