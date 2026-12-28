import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "./icons";
import { CurrentNavLinks, NavLinks } from "./nav-links";

export function SiteHeader() {
  return (
    <>
      <header data-print="hide" className="sticky top-0 z-30 border-b border-rule bg-canvas">
        <div className="wrap flex min-h-(--header-height) items-center justify-between gap-3">
          <Link href="/" aria-label="Ova, home" className="grid min-h-11 shrink-0 place-items-center whitespace-nowrap font-display text-[min(2rem,10vw)] leading-none text-primary">
            Ova
          </Link>
          <nav aria-label="Main" className="hidden md:block">
            <Suspense fallback={<NavLinks variant="header" />}>
              <CurrentNavLinks variant="header" />
            </Suspense>
          </nav>
          <div className="flex items-center gap-1">
            <Link href="/birth-controls/emergency" className="link-action justify-end text-right text-[min(0.9375rem,6vw)] leading-tight">
              Emergency contraception
            </Link>
            <Link href="/search" aria-label="Search Ova" className="grid size-[44px] shrink-0 place-items-center rounded-full text-primary hover:bg-selected">
              <Icon name="search" className="size-6" />
            </Link>
          </div>
        </div>
      </header>
      <nav
        aria-label="Main, bottom"
        data-print="hide"
        className="fixed inset-x-0 bottom-0 z-30 h-(--tabs-height) border-t border-rule bg-surface md:hidden"
      >
        <Suspense fallback={<NavLinks variant="tabs" />}>
          <CurrentNavLinks variant="tabs" />
        </Suspense>
      </nav>
    </>
  );
}
