"use client";

import Link from "next/link";
import { ClinicLink } from "./clinic/clinic-link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/birth-controls", label: "Birth controls" },
  { href: "/compare", label: "Compare" },
  { href: "/anatomy", label: "Anatomy" },
];

export function CurrentNavLinks({ variant }: { variant: "header" | "tabs" }) {
  return <NavLinks variant={variant} pathname={usePathname()} />;
}

export function NavLinks({ variant, pathname }: { variant: "header" | "tabs"; pathname?: string }) {
  return (
    <ul className={variant === "tabs" ? "grid h-full grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)]" : "flex items-center gap-1"}>
      {LINKS.map(({ href, label }) => {
        const current = pathname === href || pathname?.startsWith(`${href}/`);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={current ? "page" : undefined}
              className={
                variant === "tabs"
                  ? `relative grid h-full place-items-center px-1 text-center text-[min(0.9375rem,4.9vw)] leading-tight font-semibold ${current ? "text-primary before:absolute before:inset-x-5 before:top-0 before:h-[3px] before:rounded-b-full before:bg-primary" : "text-action"}`
                  : `grid min-h-11 place-items-center rounded-full px-4 text-base font-semibold transition-colors ${current ? "bg-selected text-primary" : "text-ink hover:bg-selected"}`
              }
            >
              {label}
            </Link>
          </li>
        );
      })}
      {variant === "header" && (
        <li>
          <ClinicLink className="grid min-h-11 place-items-center rounded-full px-4 text-base font-semibold text-ink transition-colors hover:bg-selected" />
        </li>
      )}
    </ul>
  );
}
