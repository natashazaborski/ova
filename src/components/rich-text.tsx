import { Fragment } from "react";
import { parseBlocks, parseInline, splitConditions, splitFrequency } from "@/lib/content/text";

export function Inline({ text }: { text: string }) {
  return parseInline(text).map((part, i) =>
    part.bold ? (
      <strong key={i} className="font-semibold text-primary">
        {part.text}
      </strong>
    ) : (
      <Fragment key={i}>{part.text}</Fragment>
    ),
  );
}

const BULLETS =
  "space-y-2 [&>li]:relative [&>li]:pl-5 [&>li]:before:absolute [&>li]:before:left-0 [&>li]:before:top-[0.7em] [&>li]:before:h-[1.5px] [&>li]:before:w-2.5 [&>li]:before:bg-action";

/** Renders source Markdown as React text. HTML in the source stays inert. */
export function RichText({ markdown, className = "" }: { markdown: string; className?: string }) {
  return (
    <div className={`space-y-4 ${className}`}>
      {parseBlocks(markdown).map((block, i) =>
        block.type === "paragraph" ? (
          <p key={i} className="whitespace-pre-line">
            <Inline text={block.text} />
          </p>
        ) : block.ordered ? (
          <ol key={i} className="list-decimal space-y-2 pl-5">
            {block.items.map((item) => (
              <li key={item}>
                <Inline text={item} />
              </li>
            ))}
          </ol>
        ) : (
          <ul key={i} className={BULLETS}>
            {block.items.map((item) => (
              <li key={item}>
                <Inline text={item} />
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

/** Warning bullets, with the source's own frequency label set apart. */
export function WarningList({ markdown }: { markdown: string }) {
  const items = parseBlocks(markdown).flatMap((b) => (b.type === "list" ? b.items : [b.text]));
  return (
    <ul className="divide-y divide-rule border-y border-rule">
      {items.map((item) => {
        const { label, text } = splitFrequency(item);
        return (
          <li key={item} className="py-3.5">
            {label && <span className="mb-0.5 block text-[0.8125rem] leading-5 font-semibold tracking-wide text-action">{label}:</span>}{" "}
            <Inline text={text} />
          </li>
        );
      })}
    </ul>
  );
}

/** Long "do not use if you" sentences, broken at their own semicolons. */
export function Conditions({ markdown }: { markdown: string }) {
  return (
    <div className="space-y-5">
      {parseBlocks(markdown).map((block, i) => {
        const split = block.type === "paragraph" ? splitConditions(block.text) : null;
        if (!split) {
          return <RichText key={i} markdown={block.type === "paragraph" ? block.text : block.items.map((x) => `- ${x}`).join("\n")} />;
        }
        return (
          <div key={i}>
            <p>
              <Inline text={split.lead} />
            </p>
            <ul className={`mt-2 ${BULLETS}`}>
              {split.items.map((item) => (
                <li key={item}>
                  <Inline text={item} />
                </li>
              ))}
            </ul>
            {split.rest && (
              <p className="mt-3">
                <Inline text={split.rest} />
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** One level of extra detail. Never nest these. */
export function Deeper({ label = "Go deeper", children }: { label?: string; children: React.ReactNode }) {
  return (
    <details className="mt-5 rounded-control bg-learn">
      <summary className="flex min-h-12 items-center justify-between gap-3 rounded-control px-4 py-2.5 font-semibold text-primary">
        <span>{label}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="turn size-5 shrink-0 transition-[rotate] duration-200" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="space-y-5 px-4 pt-1 pb-5">{children}</div>
    </details>
  );
}
