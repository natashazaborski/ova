import { z } from "zod";
import { METHOD_IDS } from "@/lib/content/ids";
import { guidePath, readSlug } from "@/lib/handoff/links";
import { configuredOrigin, judge } from "@/lib/handoff/registry";
import type { Blocker } from "@/lib/handoff/release";
import { effectsOf } from "@/lib/content/effectiveness";
import { getReviewedNumbers } from "@/lib/content/library";
import { buildTakeHome, type TakeHome } from "@/lib/handoff/take-home";

const bodySchema = z.strictObject({ ids: z.array(z.enum(METHOD_IDS)).min(1).max(2) });
export type HandoffReply = { origin: string | null; url: string | null; blockers: Blocker[]; /** Exactly what the patient would open. Null unless allowed. */ guide: TakeHome | null };

const send = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * May this guide be handed over right now? Sent as a POST so the choice of
 * method stays out of addresses and access logs. It keeps nothing.
 */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && URL.parse(origin)?.host !== request.headers.get("host"))) return send({ error: "not-allowed" }, 403);
  if (Number(request.headers.get("content-length") ?? 0) > 500) return send({ error: "too-long" }, 413);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const path = parsed.success ? guidePath(parsed.data.ids) : null;
  if (!parsed.success || !path) return send({ error: "not-understood" }, 400);
  const site = configuredOrigin();
  const { blockers: held, library, release } = judge(parsed.data.ids);
  const blockers: Blocker[] = [...held, ...(site ? [] : [{ code: "no-origin" } as const])];
  const open = site !== null && blockers.length === 0;
  const reply: HandoffReply = { origin: site, url: open ? site + path : null, blockers, guide: open && library && release ? buildTakeHome(library, readSlug(path.slice("/take-home/".length))!, release, null, effectsOf(getReviewedNumbers())) : null };
  return send(reply);
}
