import type { Metadata } from "next";
import { AnatomyFigure } from "@/components/art/anatomy-figure";
import { DraftBadge, Unpublished } from "@/components/content-status";
import { CycleTimeline } from "@/components/cycle-timeline";
import { GlossaryList } from "@/components/glossary-list";
import { toStructures } from "@/components/method-figure";
import { Deeper, RichText } from "@/components/rich-text";
import { getLibrary } from "@/lib/content/library";

export const metadata: Metadata = { title: "Anatomy" };

export default function AnatomyPage() {
  const loaded = getLibrary();
  if (!loaded) return <Unpublished title="Anatomy" />;
  const { library, stage } = loaded;
  const { simple, "in-depth": inDepth } = library.cycle;
  const [opening, ...rest] = simple.intro.split("\n\n");

  return (
    <div className="wrap pt-8 md:pt-14">
      <DraftBadge stage={stage} />
      <h1 className="title-display mt-4">Anatomy and your cycle</h1>
      <ul className="mt-3 flex flex-wrap gap-x-6">
        {[
          ["#parts", "The parts"],
          ["#cycle", "Your cycle"],
          ["#words", "Definitions"],
        ].map(([href, label]) => (
          <li key={href}>
            <a href={href} className="link-action">
              {label}
            </a>
          </li>
        ))}
      </ul>

      <section id="parts" aria-labelledby="parts-title" className="mt-10">
        <h2 id="parts-title" className="title-section">
          The parts
        </h2>
        <p className="mt-1 mb-5">Choose a name to find it on the diagram.</p>
        <figure className="rounded-card bg-surface p-3 sm:p-6">
          <AnatomyFigure
            structures={toStructures(library, ["ovary", "tube", "uterus", "lining", "cervix", "vagina"])}
            label="Front view diagram of the uterus, ovaries, fallopian tubes, cervix and vagina. The numbered parts are listed with the diagram."
          />
          <figcaption className="mt-4 text-[0.9375rem] text-ink-soft">
            2D diagram, simplified and not to scale.{stage === "draft" && " Not yet clinically reviewed."}
          </figcaption>
        </figure>
      </section>

      <section id="cycle" aria-labelledby="cycle-title" className="mt-16">
        <h2 id="cycle-title" className="title-section">
          {simple.heading}
        </h2>
        <div className="mt-4 grid items-start gap-x-14 gap-y-8 lg:grid-cols-2">
          <div>
            <RichText markdown={opening} className="mb-6 text-lg" />
            <figure className="rounded-card bg-surface p-4 sm:p-6">
              <CycleTimeline />
              <figcaption className="mt-3 text-[0.9375rem] text-ink-soft">
                Days in a 28-day example. The numbers match the stages in the text. This is not a prediction of your own cycle.
              </figcaption>
            </figure>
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
          </div>
        </div>
      </section>

      <section id="words" aria-labelledby="words-title" className="mt-16">
        <h2 id="words-title" className="title-section mb-4">
          Definitions
        </h2>
        <GlossaryList terms={library.glossary} />
      </section>
    </div>
  );
}
