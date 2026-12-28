import type { ReactNode } from "react";
import type { MethodId } from "@/lib/content/ids";
import type { MethodCard } from "@/lib/content/selectors";
import { MethodArt } from "./art/method-art";

/** These two are not everyday methods, so the shelf says so. */
const KICKER: Partial<Record<MethodId, string>> = { emergency: "For emergencies", permanent: "Permanent" };

export function Shelf({ methods, renderItem }: { methods: MethodCard[]; renderItem: (method: MethodCard, object: ReactNode) => ReactNode }) {
  return (
    <ul aria-label="Methods" className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 md:gap-x-6 md:gap-y-12 lg:grid-cols-4">
      {methods.map((m) => (
        <li key={m.id}>
          {renderItem(
            m,
            <>
              <MethodArt id={m.id} className="mx-auto w-full max-w-[17rem]" />
              <span className="mt-2 block text-center font-heading text-[min(1.0625rem,5vw)] leading-snug font-semibold text-primary md:text-lg">
                {KICKER[m.id] && <span className="block text-[0.9375rem] text-action">{KICKER[m.id]} </span>}
                {m.title}
              </span>
            </>,
          )}
        </li>
      ))}
    </ul>
  );
}
