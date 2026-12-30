import { warningSigns } from "@/lib/content/words";

/** The guide's emergency line as a short list. Every word of it is kept. */
export function WarningSigns({ text }: { text: string }) {
  const found = warningSigns(text);
  if (!found) return <p className="mt-2 text-[1.125rem] font-medium">{text}</p>;
  return (
    <div data-warning-signs className="mt-2">
      <p className="text-[1.125rem] font-semibold">{found.lead}</p>
      <ul className="mt-1 grid gap-x-8 pl-5 text-[1.0625rem] sm:grid-cols-2 [&>li]:list-disc">
        {found.signs.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      {found.rest && <p className="mt-1">{found.rest}</p>}
    </div>
  );
}
