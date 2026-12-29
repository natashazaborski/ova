import type { Metadata } from "next";
import { AskHere, AskPage } from "@/components/ask/ask-here";
import { DraftBadge, Unpublished } from "@/components/content-status";
import { CycleExplainer } from "@/components/explainer/cycle-explainer";
import { GlossaryList } from "@/components/glossary-list";
import { Deeper, RichText } from "@/components/rich-text";
import { AnatomyExplorer } from "@/components/visual/anatomy-explorer";
import { getExplainerCaptions, getLibrary } from "@/lib/content/library";
import { getMethod, getTerm } from "@/lib/content/selectors";
import { resolveExplainersFor } from "@/lib/explainer/captions";

export const metadata: Metadata = { title: "Anatomy" };

export default function AnatomyPage() {
  const loaded = getLibrary();
  if (!loaded) return <Unpublished title="Anatomy" />;
  const { library, stage } = loaded;
  const { simple, "in-depth": inDepth } = library.cycle;
  const [opening, ...rest] = simple.intro.split("\n\n");

  return (
    <>
      <AskPage kind="anatomy" methods={[]} back="Back to reading" />
      <section id="parts" aria-labelledby="anatomy-title" className="bg-stage">
        <div className="wrap pt-6 pb-8">
          <DraftBadge stage={stage} />
          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-8">
            <h1 id="anatomy-title" className="title-display">
              Anatomy and your cycle
            </h1>
            <ul className="flex flex-wrap gap-x-6">
              <li>
                <a href="#cycle" className="link-action">
                  Your cycle
                </a>
              </li>
              <li>
                <a href="#words" className="link-action">
                  Definitions
                </a>
              </li>
            </ul>
          </div>
          <div className="mt-3">
            <AnatomyExplorer
              isDraft={stage === "draft"}
              definitions={{ lining: getTerm(library, "uterine lining")?.simple }}
              guides={(["copper-iud", "hormonal-iud", "ring"] as const).flatMap((id) => {
                const method = getMethod(library, id);
                return method ? [{ href: `/birth-controls/${id}`, title: method.displayDraft.title }] : [];
              })}
            />
            <AskHere id="anatomy-parts" topic={null} label="the anatomy drawing" className="mt-2" />
          </div>
        </div>
      </section>

      <div className="wrap">
      <section id="cycle" data-ask-topic="periods" aria-labelledby="cycle-title" className="mt-16">
        <h2 id="cycle-title" className="title-section">
          {simple.heading}
        </h2>
        <div className="mt-4 grid items-start gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div>
            <RichText markdown={opening} className="mb-6 text-lg" />
            <CycleExplainer explainers={resolveExplainersFor("cycle", getExplainerCaptions(), library)} isDraft={stage === "draft"} />
          </div>
          <div>
            <RichText markdown={rest.join("\n\n")} />
            <Deeper>
              <RichText markdown={inDepth.intro} />
              {Object.entries(inDepth.sections).map(([heading, markdown]) => (
                <div key={heading}>
                  <h3 className="mb-2 font-semibold">{heading}</h3>
                  <RichText markdown={markdown} />
                </div>
              ))}
            </Deeper>
            <AskHere id="anatomy-cycle" topic="periods" label="the cycle" className="mt-3" />
          </div>
        </div>
      </section>

      <section id="words" aria-labelledby="words-title" className="mt-16">
        <h2 id="words-title" className="title-section mb-4">
          Definitions
        </h2>
        <GlossaryList terms={library.glossary} />
        <AskHere id="anatomy-words" topic={null} label="a definition" />
      </section>
      </div>
    </>
  );
}
