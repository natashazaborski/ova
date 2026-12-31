import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PrintButton } from "@/components/clinic/print-button";
import { TakeHomeGuide } from "@/components/clinic/take-home-guide";
import { CareLinks } from "@/components/care-links";
import { readSlug } from "@/lib/handoff/links";
import { judge } from "@/lib/handoff/registry";
import { SAMPLE } from "@/lib/handoff/sample";
import { effectsOf } from "@/lib/content/effectiveness";
import { getReviewedNumbers } from "@/lib/content/library";
import { buildTakeHome, type TakeHome } from "@/lib/handoff/take-home";

/** The title never names a method, because it stays in browser history. */
export const metadata: Metadata = { title: "Take-home guide", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function TakeHomePage({ params }: PageProps<"/take-home/[guide]">) {
  return (
    <div data-bare className="wrap max-w-[60rem] py-6 md:py-10 print:p-0">
      <p className="mb-6 font-display text-3xl leading-none text-primary print:mb-2 print:text-xl">Ova</p>
      <Suspense fallback={<p className="min-h-[70vh] text-ink-soft">Opening the guide…</p>}>
        <Guide params={params} />
      </Suspense>
    </div>
  );
}

/** Checked again on every visit, so an old link or code cannot outlive approval. */
async function find(slug: string): Promise<TakeHome | null> {
  await connection();
  if (process.env.NODE_ENV === "development" && slug === "sample") return SAMPLE;
  const ids = readSlug(slug);
  if (!ids) return null;
  const { blockers, library, release } = judge(ids);
  return blockers.length === 0 && library && release ? buildTakeHome(library, ids, release, null, effectsOf(getReviewedNumbers())) : null;
}

async function Guide({ params }: Pick<PageProps<"/take-home/[guide]">, "params">) {
  const guide = await find((await params).guide);
  if (!guide)
    return (
      <div className="max-w-2xl" data-handout="none">
        <h1 className="title-display">This guide isn’t available</h1>
        <p className="mt-4 text-lg">It may have been updated or withdrawn, or the link may be incomplete. Ova only shares guides that a licensed clinician has reviewed and that are still up to date.</p>
        <p className="mt-4 text-lg">Ask your clinic or a pharmacist for current information. If you need care or advice now, these Ontario services can help.</p>
        <CareLinks />
      </div>
    );
  return (
    <>
      <div data-print="hide" className="mb-6">
        <PrintButton />
      </div>
      <TakeHomeGuide guide={guide} />
    </>
  );
}
