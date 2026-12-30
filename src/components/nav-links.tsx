"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ClinicLink } from "./clinic/clinic-link";
import { Icon } from "./icons";

const LINKS = [
  { href: "/birth-controls", label: "Birth controls" },
  { href: "/compare", label: "Compare" },
  { href: "/anatomy", label: "Anatomy" },
];
const isCurrent = (pathname: string | undefined, href: string) => pathname === href || Boolean(pathname?.startsWith(`${href}/`));

export const CurrentNavLinks = () => <NavLinks pathname={usePathname()} />;

export function NavLinks({ pathname }: { pathname?: string }) {
  return (
    <ul className="flex h-full items-stretch gap-[clamp(20px,3.4vw,56px)]">
      {LINKS.map(({ href, label }) => {
        const current = isCurrent(pathname, href);
        return (
          <li key={href} className="flex">
            <Link href={href} aria-current={current ? "page" : undefined} className={`relative grid min-h-11 place-items-center text-base text-primary hover:underline hover:underline-offset-8 ${current ? "font-bold after:absolute after:inset-x-0 after:bottom-[-1px] after:h-[3px] after:rounded-full after:bg-action hover:no-underline" : "font-medium"}`}>
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export const CurrentNavMenu = () => {
  const pathname = usePathname();
  // A new page starts with the menu closed.
  return <NavMenu key={pathname} pathname={pathname} />;
};

function NavMenu({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => e.target instanceof Node && !root.current?.contains(e.target) && setOpen(false);
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const link = "flex min-h-[48px] items-center rounded-[10px] px-4 text-[1.0625rem]";
  return (
    <div
      ref={root}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button ref={button} type="button" aria-label="Menu" aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen(!open)} className="-mr-[10px] grid size-[44px] place-items-center rounded-full text-primary">
        <Icon name={open ? "close" : "menu"} className="size-[26px]" />
      </button>
      {open && (
        <nav id="site-menu" aria-label="Main" className="absolute top-full right-0 w-[min(20rem,100vw)] rounded-bl-card border border-t-0 border-rule bg-surface p-2 shadow-panel">
          <ul>
            {[...LINKS, { href: "/appointment", label: "Questions for a visit" }, { href: "/search", label: "Search" }].map(({ href, label }) => (
              <li key={href}>
                <Link href={href} aria-current={isCurrent(pathname, href) ? "page" : undefined} className={`${link} ${isCurrent(pathname, href) ? "bg-learn font-bold" : "hover:bg-selected"}`}>
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <ClinicLink className={`${link} hover:bg-selected`} />
            </li>
          </ul>
        </nav>
      )}
    </div>
  );
}
