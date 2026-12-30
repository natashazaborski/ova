import type { Metadata } from "next";
import { Suspense } from "react";
import { DraftNote, Unpublished } from "@/components/content-status";
import { MethodBrowser } from "@/components/method-browser";
import { getLibrary, getPlain } from "@/lib/content/library";
import { plainCard } from "@/lib/content/words";
import { getCatalogue } from "@/lib/content/selectors";

export const metadata: Metadata = { title: "Birth controls" };

const PROMPTS: Record<string, { title: string; hint: string }> = {
  considering: {
    title: "Which methods are you curious about?",
    hint: "Open one to see how it works, or compare two. Not sure yet? Look through them all.",
  },
  using: {
    title: "Which method are you using?",
    hint: "Its guide shows what might change, how it works and when to get help.",
  },
  browse: { title: "Birth controls", hint: "Open a method to see how it works, or compare two." },
};

export default function BirthControlsPage({ searchParams }: PageProps<"/birth-controls">) {
  const loaded = getLibrary();
  if (!loaded) return <Unpublished title="Birth controls" />;

  return (
    <div className="wrap pt-6 md:pt-8">
      <DraftNote stage={loaded.stage} />
      <Suspense fallback={<Prompt goal="browse" />}>
        <PromptFromUrl searchParams={searchParams} />
      </Suspense>
      <div className="mt-5">
        <MethodBrowser methods={getCatalogue(loaded.library).map((c) => plainCard(c, getPlain()))} />
      </div>
    </div>
  );
}

async function PromptFromUrl({ searchParams }: Pick<PageProps<"/birth-controls">, "searchParams">) {
  const { goal } = await searchParams;
  return <Prompt goal={goal === "considering" || goal === "using" ? goal : "browse"} />;
}

function Prompt({ goal }: { goal: keyof typeof PROMPTS }) {
  const { title, hint } = PROMPTS[goal];
  return (
    <div className="mt-4 max-w-3xl">
      <h1 className="title-display">{title}</h1>
      <p className="mt-3 text-lg">{hint}</p>
    </div>
  );
}
