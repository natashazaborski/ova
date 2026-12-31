import { buildComparison, getAnnualMeasures, getLongTermNotes, type Measure } from "../content/comparison";
import type { Effect, Effects } from "../content/effectiveness";
import type { MethodId } from "../content/ids";
import type { Plain } from "../content/plain";
import type { Library } from "../content/schema";
import { getMethod, getSharedGuidance } from "../content/selectors";
import { SHARED_FOR } from "../content/shared-for";
import { stripBullet } from "../content/text";
import type { Release } from "./release";

export type TakeHomeMethod = {
  key: string;
  /** For the drawing. Null when it has no approved picture. */
  art: MethodId | null;
  title: string;
  summary: string;
  /** The short version in everyday words, when there is one this build may use. */
  plain: { summary: string; like: string; tricky: string; how: string } | null;
  hormones: string;
  benefits: string[];
  tradeoffs: string[];
  cycle: string;
  measures: Measure[] | null;
  /** The same figures the site shows, when they may be used here. */
  effects: Effect[] | null;
  longTerm: string[];
  warnings: string;
  check: string;
  extra: string[];
  sources: string[] | null;
  reviewer: string;
  reviewed: string;
  expires: string | null;
};
export type TakeHome = {
  /** Draft and sample are only ever shown in local development. */
  stage: "approved" | "draft" | "sample";
  title: string;
  methods: TakeHomeMethod[];
  /** Set when yearly figures would mislead for this pair. */
  purposeNote: string | null;
  emergency: string;
  sti: string;
  frequency: string;
  disclaimer: string;
  questions: string[];
};

export type PlainGuides = Plain["guides"];
const pickPlain = ({ summary, like, tricky, how }: PlainGuides[MethodId]) => ({ summary, like, tricky, how });

/** Fields are picked by name. Nothing new in the guides can slip through. */
export function buildTakeHome(library: Library, ids: MethodId[], release: Release | null, plain: PlainGuides | null = null, effects: Effects = {}): TakeHome | null {
  const methods = ids.map((id) => getMethod(library, id));
  if (methods.length === 0 || methods.some((m) => !m)) return null;
  const pair = ids.length === 2 ? buildComparison(library, ids[0], ids[1]) : null;
  const eventOnly = pair?.eventOnly ?? null;
  return {
    stage: release ? "approved" : "draft",
    title: methods.map((m) => m!.displayDraft.title).join(" and "),
    purposeNote: eventOnly ? `${eventOnly.title}: ${eventOnly.summary} Yearly pregnancy figures are left out here because they do not compare.` : null,
    methods: methods.map((method) => {
      const m = method!, entry = release?.guides[m.id];
      return {
        key: m.id,
        art: !release || entry?.illustration ? m.id : null,
        title: m.displayDraft.title,
        summary: m.displayDraft.summary,
        plain: plain ? pickPlain(plain[m.id]) : null,
        hormones: m.displayDraft.hormoneFieldRaw,
        benefits: m.displayDraft.pros.map(stripBullet),
        tradeoffs: m.displayDraft.cons.map(stripBullet),
        cycle: m.simple.sections["Effect on your cycle"],
        measures: eventOnly ? null : getAnnualMeasures(m),
        effects: eventOnly ? null : (effects[m.id] ?? null),
        longTerm: getLongTermNotes(m),
        warnings: m.simple.sections["Good to know (warnings)"],
        check: m.simple.sections["Who should check first"],
        extra: (SHARED_FOR[m.id] ?? []).map((key) => getSharedGuidance(library, key)),
        sources: !release || entry?.sources ? m.inDepth.sections["Want to read more"].split("\n").map(stripBullet).filter(Boolean) : null,
        reviewer: m.reviewedBy ?? "Not yet reviewed",
        reviewed: m.reviewedAt ?? "Not yet reviewed",
        expires: entry?.expiresAt ?? null,
      };
    }),
    emergency: getSharedGuidance(library, "emergency"),
    sti: getSharedGuidance(library, "sti"),
    frequency: getSharedGuidance(library, "frequency"),
    disclaimer: getSharedGuidance(library, "disclaimer"),
    questions: release?.questions ?? [],
  };
}

/** Turns a cited PubMed number into its address. Invents nothing. */
export function sourceParts(citation: string): { text: string; href?: string }[] {
  return citation.split(/(PMID \d{5,9}|PMC\d{5,9})/).filter(Boolean).map((text) => {
    const pmid = /^PMID (\d+)$/.exec(text)?.[1], pmc = /^PMC\d+$/.test(text) ? text : null;
    return pmid ? { text, href: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` } : pmc ? { text, href: `https://pmc.ncbi.nlm.nih.gov/articles/${pmc}/` } : { text };
  });
}
