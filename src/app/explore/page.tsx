import type { Metadata } from "next";
import Link from "next/link";
import { CareLinks } from "@/components/care-links";
import { DraftBadge } from "@/components/content-status";
import { Icon } from "@/components/icons";
import { SearchPanel } from "@/components/search-panel";
import { getLibrary } from "@/lib/content/library";
import { buildSearchIndex } from "@/lib/content/search";

export const metadata: Metadata = { title: "What would help right now?" };

const PLACES = [
  { href: "/birth-controls", title: "Browse all methods" },
  { href: "/birth-controls/emergency", title: "Emergency contraception" },
  { href: "/anatomy#cycle", title: "Learn how a cycle works" },
  { href: "/appointment", title: "Prepare questions for a visit" },
];

export default function ExplorePage() {
  const loaded = getLibrary();
  return (
    <div className="wrap pt-8 md:pt-14">
      <div className="max-w-2xl">
        {loaded && <DraftBadge stage={loaded.stage} />}
        <h1 className="title-display mt-4">What would help right now?</h1>
        <ul className="mt-8 border-t border-rule">
          {PLACES.map((p) => (
            <li key={p.href} className="border-b border-rule">
              <Link href={p.href} className="-mx-[12px] flex min-h-16 items-center justify-between gap-4 rounded-control px-[12px] py-3 text-lg hover:bg-learn">
                {p.title}
                <Icon name="arrow" className="size-6 text-action" />
              </Link>
            </li>
          ))}
        </ul>
        {loaded && (
          <div className="mt-10">
            <SearchPanel entries={buildSearchIndex(loaded.library)} />
          </div>
        )}
        <h2 className="title-section mt-12">Find care in Ontario</h2>
        <CareLinks />
      </div>
    </div>
  );
}
