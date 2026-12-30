"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { compareHref } from "@/lib/content/ids";
import { resolvePair } from "@/lib/content/pair";
import { Icon } from "./icons";

const SAFE = /^[a-z0-9-]+$/;

/** Rebuilds the exact comparison a reader came from, place and all. */
function useComparisonHref() {
  const params = useSearchParams();
  const { a, b } = resolvePair(params.get("a"), params.get("b"));
  if (!a || !b) return null;
  const extra = ["part", "row"]
    .map((key) => [key, params.get(key)] as const)
    .filter(([, value]) => value && SAFE.test(value))
    .map(([key, value]) => `&${key}=${value}`);
  return compareHref(a, b) + extra.join("");
}
export const BackLinkFromUrl = () => <BackLink back={useComparisonHref()} />;

export function BackLink({ back = null }: { back?: string | null }) {
  return (
    <Link href={back ?? "/birth-controls"} scroll={back ? false : undefined} className="link-action font-medium! no-underline! hover:underline!">
      <Icon name="back" /> {back ? "Back to comparison" : "All methods"}
    </Link>
  );
}
