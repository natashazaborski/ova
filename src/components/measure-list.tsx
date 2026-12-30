import type { Measure } from "@/lib/content/comparison";

export function MeasureList({ measures }: { measures: Measure[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-10 gap-y-2">
      {measures.map((m) => (
        <li key={m.label ?? m.value}>
          {m.label && <span className="block text-[0.9375rem] font-medium">{m.label} </span>}
          <span className="font-display text-[min(2.5rem,12vw)] font-semibold leading-[1.1] text-primary">{m.value}</span>
        </li>
      ))}
    </ul>
  );
}
