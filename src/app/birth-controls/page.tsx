import type { Metadata } from "next";
import { Suspense } from "react";
import { DraftBadge, Unpublished } from "@/components/content-status";
import { MethodBrowser } from "@/components/method-browser";
import { getLibrary } from "@/lib/content/library";
import { getCatalogue } from "@/lib/content/selectors";

export const metadata: Metadata = { title: "Birth controls" };

const PROMPTS: Record<string, { title: string; hint: string }> = {
  considering: {
    title: "Which methods are you curious about?",
    hint: "Open one to read about it, or choose two to compare. Not sure? Look through them all.",
  },
  using: {
    title: "Which method are you using?",
    hint: "Its guide has shortcuts to what might change, when to get help and how it works.",
  },
  browse: { title: "Birth controls", hint: "Open a method to read about it, or choose two to compare." },
};

export default function BirthControlsPage({ searchParams }: PageProps<"/birth-controls">) {
  const loaded = getLibrary();
  if (!loaded) return <Unpublished title="Birth controls" />;

  return (
    <div className="wrap pt-8 md:pt-14">
      <DraftBadge stage={loaded.stage} />
      <Suspense fallback={<Prompt goal="browse" />}>
        <PromptFromUrl searchParams={searchParams} />
      </Suspense>
      <div className="mt-7">
        <MethodBrowser methods={getCatalogue(loaded.library)} />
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
