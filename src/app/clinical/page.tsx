import type { Metadata } from "next";
import { ClinicApp } from "@/components/clinic/clinic-app";
import { Unpublished } from "@/components/content-status";
import { idleMinutes } from "@/lib/client/idle-minutes";
import { effectsOf } from "@/lib/content/effectiveness";
import { getExplainerCaptions, getLibrary, getNumbers, getPlain } from "@/lib/content/library";
import { resolveAll } from "@/lib/explainer/captions";

/** The same title for the whole visit, because it stays in browser history. */
export const metadata: Metadata = { title: "Clinic mode", robots: { index: false }, referrer: "no-referrer" };

export default function ClinicalPage() {
  const loaded = getLibrary();
  if (!loaded) return <Unpublished title="Clinic mode" />;
  const captions = getExplainerCaptions();
  return <ClinicApp library={loaded.library} stage={loaded.stage} explainers={captions ? resolveAll(captions, loaded.library).filter((e) => e.methodId !== "cycle" && e.level === "simple") : []} plain={getPlain()?.guides ?? null} effects={effectsOf(getNumbers())} minutes={idleMinutes(process.env.OVA_CLINIC_IDLE_MINUTES)} />;
}
