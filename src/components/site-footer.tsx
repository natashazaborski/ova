import Link from "next/link";
import { CareLinks } from "./care-links";
import { ClinicLink } from "./clinic/clinic-link";

const LINKS = [
  { href: "/birth-controls", label: "All methods" },
  { href: "/compare", label: "Compare two methods" },
  { href: "/anatomy", label: "Anatomy and your cycle" },
  { href: "/appointment", label: "Questions for a visit" },
  { href: "/search", label: "Search Ova" },
];

export function SiteFooter() {
  return (
    <footer data-site-chrome data-print="hide" className="mt-20 border-t border-rule bg-surface">
      <div className="wrap grid gap-10 py-12 md:grid-cols-3">
        <div>
          <p className="font-heading text-3xl leading-none font-extrabold tracking-[-0.05em] text-primary lowercase">Ova</p>
          <p className="mt-3 max-w-xs text-[0.9375rem] text-ink-soft">
            Ova offers general education. It does not replace care from a clinician or pharmacist.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul>
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="inline-flex min-h-11 items-center hover:underline">
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <ClinicLink className="inline-flex min-h-11 items-center hover:underline" />
            </li>
          </ul>
        </nav>
        <div>
          <p className="font-semibold text-primary">Care in Ontario</p>
          <CareLinks />
        </div>
      </div>
    </footer>
  );
}
