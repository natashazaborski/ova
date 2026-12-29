import { z } from "zod";
import { METHOD_IDS, type MethodId } from "../content/ids";

/**
 * Who allowed which guide to leave the clinic, and until when. It is kept
 * apart from the guides, so approving wording never publishes a handout.
 */
const text = z.string().trim().min(1);
const day = z.iso.date();
const entry = z.strictObject({
  status: z.enum(["published", "withdrawn"]),
  approvedBy: text,
  approvedAt: day,
  /** Every handout runs out. Someone has to look again. */
  expiresAt: day,
  /** Approved separately from the words. */
  illustration: z.boolean(),
  sources: z.boolean(),
});
export const releaseSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** SHA-256 of the exact library.json that was approved. */
  librarySha256: z.string().regex(/^[0-9a-f]{64}$/),
  guides: z.partialRecord(z.enum(METHOD_IDS), entry),
  /** Generic questions to take to a visit. Approved wording only. */
  questions: z.array(text.max(160)).max(8),
});
export type Release = z.infer<typeof releaseSchema>;
export type ReleaseEntry = z.infer<typeof entry>;

export type Blocker = { code: "no-release" | "changed" | "not-published" | "withdrawn" | "expired" | "not-yet" | "no-origin"; methodId?: MethodId };

/** Everything standing between these guides and a patient's hands, today. */
export function blockersFor(ids: MethodId[], release: Release | null, librarySha256: string | null, today: string): Blocker[] {
  if (!release || !librarySha256) return [{ code: "no-release" }];
  if (release.librarySha256 !== librarySha256) return [{ code: "changed" }];
  return ids.flatMap((methodId): Blocker[] => {
    const guide = release.guides[methodId];
    if (!guide) return [{ code: "not-published", methodId }];
    if (guide.status === "withdrawn") return [{ code: "withdrawn", methodId }];
    if (today < guide.approvedAt) return [{ code: "not-yet", methodId }];
    return today >= guide.expiresAt ? [{ code: "expired", methodId }] : [];
  });
}
/** The date in Ontario, where the clinics are. */
export const todayInOntario = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
