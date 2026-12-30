import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AskProvider } from "@/components/ask/ask-provider";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getLibrary, getPlain } from "@/lib/content/library";
import { termEntries } from "@/lib/content/plain";
import "./globals.css";

const inter = localFont({
  src: "../fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-inter",
});
const manrope = localFont({
  src: "../fonts/manrope-latin-wght-normal.woff2",
  weight: "200 800",
  variable: "--font-manrope",
});

export const metadata: Metadata = {
  title: { default: "Ova · Birth control, made clear", template: "%s · Ova" },
  description: "See how each birth control method works and compare the trade-offs.",
};

export const viewport: Viewport = { themeColor: "#fbfaf6" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  const loaded = getLibrary(), plain = getPlain();
  const entries = loaded && plain ? termEntries(plain, loaded.library) : [];
  return (
    <html lang="en-CA" className={`${inter.variable} ${manrope.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="btn btn-primary sr-only z-50 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
          Skip to content
        </a>
        <AskProvider terms={entries}>
          <SiteHeader />
          <main id="main" tabIndex={-1} className="flex-1 outline-none">
            {children}
          </main>
          <SiteFooter />
        </AskProvider>
      </body>
    </html>
  );
}
