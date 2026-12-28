"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { compareHref } from "@/lib/content/ids";
import { resolvePair } from "@/lib/content/pair";
import { Icon } from "./icons";

/** Appears only when the guide was opened from a comparison. */
export function ReturnBar() {
  const params = useSearchParams();
  const { a, b } = resolvePair(params.get("a"), params.get("b"));
  if (!a || !b) return null;
  const row = params.get("row");
  const href = compareHref(a, b) + (row && /^[a-z-]+$/.test(row) ? `&row=${row}` : "");
  return (
    <div data-print="hide" className="sticky top-(--header-height) z-20 border-b border-rule bg-learn">
      <div className="wrap">
        <Link href={href} scroll={false} className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline">
          <Icon name="back" /> Back to comparison
        </Link>
      </div>
    </div>
  );
}
