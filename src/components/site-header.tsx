import Link from "next/link";
import { Suspense } from "react";
import { AskButton } from "./ask/ask-here";
import { Icon } from "./icons";
import { CurrentNavLinks, NavLinks } from "./nav-links";

export function SiteHeader() {
  return (
    <>
      <header data-site-chrome data-print="hide" className="sticky top-0 z-30 border-b border-rule bg-canvas">
        <div className="wrap flex min-h-(--header-height) items-center justify-between gap-[8px]">
          <Link href="/" aria-label="Ova, home" className="grid min-h-11 shrink-0 place-items-center whitespace-nowrap font-display text-[min(2rem,10vw)] leading-none text-primary">
            Ova
          </Link>
          <nav aria-label="Main" className="hidden md:block">
            <Suspense fallback={<NavLinks variant="header" />}>
              <CurrentNavLinks variant="header" />
            </Suspense>
          </nav>
          <div className="flex min-w-0 items-center gap-[4px]">
            <Link href="/birth-controls/emergency" className="link-action justify-end min-w-0 text-right text-[min(0.9375rem,4.9vw)] leading-tight">
              Emergency contraception
            </Link>
            <AskButton className="ml-[4px] flex min-h-[44px] shrink-0 cursor-pointer items-center gap-[6px] rounded-full bg-primary px-[12px] text-[min(0.9375rem,4.6vw)] font-semibold text-white transition-colors hover:bg-primary-hover sm:px-[16px]">
              <Icon name="ask" className="size-[18px] max-[359px]:hidden" /> Ask<span className="max-sm:hidden">Ova</span>
            </AskButton>
            <Link href="/search" aria-label="Search Ova" className="grid size-[44px] shrink-0 place-items-center rounded-full text-primary hover:bg-selected">
              <Icon name="search" className="size-[24px]" />
            </Link>
          </div>
        </div>
      </header>
      <nav
        aria-label="Main, bottom"
        data-site-chrome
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
