import Link from "next/link";
import { Suspense } from "react";
import { AskButton } from "./ask/ask-here";
import { Icon } from "./icons";
import { CurrentNavLinks, CurrentNavMenu, NavLinks } from "./nav-links";

/** One light bar on every screen size. Phones fold the links into a menu. */
export function SiteHeader() {
  return (
    <header data-site-chrome data-print="hide" className="sticky top-0 z-30 border-b border-rule bg-canvas">
      <div className="wrap flex min-h-(--header-height) items-stretch justify-between gap-[10px]">
        <Link href="/" aria-label="Ova, home" className="grid min-h-11 shrink-0 place-items-center font-heading text-[min(2.125rem,10vw)] leading-none font-extrabold tracking-[-0.05em] text-primary lowercase">
          Ova
        </Link>
        <nav aria-label="Main" className="hidden lg:ml-[7%] lg:mr-auto lg:block">
          <Suspense fallback={<NavLinks />}>
            <CurrentNavLinks />
          </Suspense>
        </nav>
        <div className="flex min-w-0 items-center gap-[6px] sm:gap-[18px]">
          <Link href="/birth-controls/emergency" className="flex min-h-[44px] min-w-0 items-center text-right text-[min(0.9375rem,4.6vw)] leading-tight font-medium text-action hover:underline">
            Emergency contraception
          </Link>
          <AskButton className="flex min-h-[44px] shrink-0 cursor-pointer items-center gap-[8px] rounded-full bg-primary px-[14px] text-[min(0.9375rem,4.6vw)] font-semibold text-white transition-colors hover:bg-primary-hover sm:px-[20px]">
            <Icon name="bars" className="size-[18px] text-[#bfe6da] [stroke-width:2.200] max-[374px]:hidden" /> <span>Ask<span className="max-sm:hidden"> Ova</span></span>
          </AskButton>
          <div className="lg:hidden">
            <Suspense>
              <CurrentNavMenu />
            </Suspense>
          </div>
        </div>
      </div>
    </header>
  );
}
