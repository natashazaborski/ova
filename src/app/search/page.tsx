import type { Metadata } from "next";
import { DraftNote, Unpublished } from "@/components/content-status";
import { SearchPanel } from "@/components/search-panel";
import { getLibrary, getPlain } from "@/lib/content/library";
import { buildSearchIndex } from "@/lib/content/search";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage() {
  const loaded = getLibrary();
  if (!loaded) return <Unpublished title="Search Ova" />;
  return (
    <div className="wrap pt-8 md:pt-14">
      <div className="max-w-2xl">
        <DraftNote stage={loaded.stage} />
        <h1 className="title-display mt-4 mb-8">What would you like to ask?</h1>
        <SearchPanel entries={buildSearchIndex(loaded.library, getPlain())} focusOnOpen />
      </div>
    </div>
  );
}
