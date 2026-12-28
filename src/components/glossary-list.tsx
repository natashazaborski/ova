import type { GlossaryTerm } from "@/lib/content/schema";
import { Icon } from "./icons";

/** Plain definition on show; the scientific one is a tap away. */
export function GlossaryList({ terms }: { terms: GlossaryTerm[] }) {
  return (
    <ul className="grid gap-x-10 border-t border-rule md:grid-cols-2">
      {terms.map((t) => (
        <li key={t.term} className="border-b border-rule">
          <details>
            <summary className="flex min-h-16 items-start justify-between gap-3 py-3">
              <span>
                <span className="block font-semibold text-primary">{t.term}</span>
                <span className="block text-base">{t.simple}</span>
              </span>
              <Icon name="chevron" className="turn mt-1 size-5 text-action transition-[rotate] duration-200" />
            </summary>
            <p className="pb-4 text-base text-ink-soft">
              <span className="font-semibold">Scientific:</span> {t.scientific}
            </p>
          </details>
        </li>
      ))}
    </ul>
  );
}
