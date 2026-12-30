import { parseBlocks, parseInline, splitConditions, splitFrequency } from "@/lib/content/text";
import { Terms } from "./terms/terms";

export function Inline({ text }: { text: string }) {
  return parseInline(text).map((part, i) =>
    part.bold ? (
      <strong key={i} className="font-semibold text-primary">
        {part.text}
      </strong>
    ) : (
      <Terms key={i} text={part.text} />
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

const sentenceCase = (label: string) => label[0] + label.slice(1).toLowerCase();

/** Warning bullets, with the source's own frequency label set apart. */
export function WarningList({ markdown }: { markdown: string }) {
  const items = parseBlocks(markdown).flatMap((b) => (b.type === "list" ? b.items : [b.text]));
  return (
    <ul className="space-y-5">
      {items.map((item) => {
        const { label, text } = splitFrequency(item);
        return (
          <li key={item}>
            {label && <span className="font-semibold text-action">{sentenceCase(label)}: </span>}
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
    <details className="deeper mt-6 [[data-answer]_&]:mt-1">
      <summary className="link-action">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M5 12h14" />
          <path d="M12 5v14" className="when-closed" />
        </svg>
        {label}
      </summary>
      <div className="mt-2 border-l-2 border-action/30 pl-5">{children}</div>
    </details>
  );
}
