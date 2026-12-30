import type { Metadata } from "next";
import Link from "next/link";
import { CareLinks } from "@/components/care-links";
import { DraftNote } from "@/components/content-status";
import { CHOICE } from "@/lib/choice-style";
import { SearchPanel } from "@/components/search-panel";
import { getLibrary, getPlain } from "@/lib/content/library";
import { buildSearchIndex } from "@/lib/content/search";

export const metadata: Metadata = { title: "What would help right now?" };

const PLACES = [
  { href: "/birth-controls", title: "Browse all methods" },
  { href: "/birth-controls/emergency", title: "Emergency contraception" },
  { href: "/anatomy#cycle", title: "See how a cycle works" },
  { href: "/appointment", title: "Prepare questions for a visit" },
];

export default function ExplorePage() {
  const loaded = getLibrary();
  return (
    <div className="wrap pt-8 md:pt-14">
      <div className="max-w-2xl">
        {loaded && <DraftNote stage={loaded.stage} />}
        <h1 className="title-display mt-4">What would help right now?</h1>
        <ul className="mt-7 flex flex-wrap gap-3">
          {PLACES.map((p) => (
            <li key={p.href}>
              <Link href={p.href} className={CHOICE}>
                {p.title}
              </Link>
            </li>
          ))}
        </ul>
        {loaded && (
          <div className="mt-10">
            <SearchPanel entries={buildSearchIndex(loaded.library, getPlain())} />
          </div>
        )}
        <h2 className="title-section mt-12">Find care in Ontario</h2>
        <CareLinks />
      </div>
    </div>
  );
}
