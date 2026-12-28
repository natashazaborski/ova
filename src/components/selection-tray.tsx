import Link from "next/link";
import { compareHref } from "@/lib/content/ids";
import type { MethodCard } from "@/lib/content/selectors";
import { Icon } from "./icons";

/** The "1 of 2" bar. Sits above the phone tabs and announces changes. */
export function SelectionTray({
  a,
  b,
  onRemove,
}: {
  a: MethodCard | null;
  b: MethodCard | null;
  onRemove: (method: MethodCard) => void;
}) {
  const chosen = [a, b].filter((m) => m !== null);
  return (
    <div role="region" aria-label="Your comparison" className="pointer-events-none sticky bottom-(--tabs-height) z-20 mt-8 pb-3 md:bottom-0 md:pb-5">
      <p aria-live="polite" className="sr-only">
        {chosen.length} of 2 chosen{chosen.length > 0 && `: ${chosen.map((m) => m.title).join(" and ")}`}
      </p>
      {chosen.length > 0 && (
        <div className="pointer-events-auto mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-card border border-rule bg-surface p-3 pl-4 shadow-panel">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
            <span aria-hidden="true" className="mr-1 text-[0.9375rem] font-semibold whitespace-nowrap text-primary">
              {chosen.length} of 2
            </span>
            {chosen.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onRemove(m)}
                aria-label={`Remove ${m.title}`}
                className="inline-flex min-h-11 items-center gap-1 rounded-full px-1.5 text-left text-[0.9375rem] leading-5 hover:bg-selected"
              >
                {m.title}
                <Icon name="close" className="size-4 text-ink-soft" />
              </button>
            ))}
          </div>
          {a && b ? (
            <Link href={compareHref(a.id, b.id)} className="btn btn-primary w-full sm:w-auto">
              Compare these two
            </Link>
          ) : (
            <span className="pr-2 text-[0.9375rem] text-ink-soft">Choose one more</span>
          )}
        </div>
      )}
    </div>
  );
}
