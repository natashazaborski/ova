import { HomeExperience, type HomeMethod } from "@/components/home-experience";
import { getExplainers, getLibrary, getPlain } from "@/lib/content/library";
import { getCatalogue } from "@/lib/content/selectors";

/** The first screen shows a real explanation, when there is one this build may show. */
export default function Home() {
  const loaded = getLibrary(), plain = getPlain();
  const methods: HomeMethod[] = loaded && plain
    ? getCatalogue(loaded.library).flatMap(({ id }) => {
        const { title, summary, the } = plain.guides[id];
        // One version is enough for an example. The guide has the rest.
        const first = getExplainers(id, loaded.library).find((e) => e.level === "simple");
        return first ? [{ id, title, summary, the, explainer: { ...first, text: first.text.map((t) => ({ ...t, passages: [] })), references: [] } }] : [];
      })
    : [];
  return <HomeExperience methods={methods} isDraft={loaded?.stage === "draft"} />;
}
