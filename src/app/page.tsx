import { Suspense } from "react";
import { HomeExperience, type HomeMethod } from "@/components/home-experience";
import { effectsOf } from "@/lib/content/effectiveness";
import { getExplainers, getLibrary, getNumbers, getPlain } from "@/lib/content/library";
import { getCatalogue } from "@/lib/content/selectors";
import { toSentences } from "@/lib/content/text";

/** The first screen is one method: what it is, how well it works and how. */
export default function Home() {
  const loaded = getLibrary(), plain = getPlain(), effects = effectsOf(getNumbers());
  const methods: HomeMethod[] = loaded && plain
    ? getCatalogue(loaded.library).flatMap(({ id }) => {
        const { title, summary, the, how, like, tricky, use } = plain.guides[id];
        // Every kind of one method, in the simple version. The guide has the science.
        const films = getExplainers(id, loaded.library).filter((e) => e.level === "simple").map((e) => ({ ...e, text: e.text.map((t) => ({ ...t, passages: [] })), references: [] }));
        const event = id === "emergency" ? [use[0], "This is for use after sex, not all year long. So there’s no yearly number."] : null;
        return films.length ? [{ id, title, summary, the, how, like: toSentences(like), tricky: toSentences(tricky), effects: effects[id] ?? [], event, films }] : [];
      })
    : [];
  return (
    <Suspense fallback={<HomeExperience methods={methods} isDraft={loaded?.stage === "draft"} picked={null} />}>
      <HomeExperience methods={methods} isDraft={loaded?.stage === "draft"} />
    </Suspense>
  );
}
