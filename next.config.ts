import { existsSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";

// Windows tools often save as UTF-16. Next then reads no settings at all, and
// says nothing, so say it here. Never print what the file holds.
if (process.env.NODE_ENV !== "production" && existsSync(".env.local")) {
  const [a, b] = readFileSync(".env.local");
  if ((a === 0xff && b === 0xfe) || (a === 0xfe && b === 0xff)) console.warn("\n⚠ .env.local is saved as UTF-16, so its settings are being ignored. Save it as UTF-8 and restart.\n");
}

const nextConfig: NextConfig = {
  // Only `npm run test:release` sets this, to keep its build apart.
  ...(process.env.OVA_TEST_DIST ? { distDir: process.env.OVA_TEST_DIST } : {}),
  // The dev badge covers the phone navigation. Errors still show an overlay.
  devIndicators: false,
  // Belt and braces: drafts are never bundled, and never traced for deployment.
  outputFileTracingExcludes: { "/*": ["./content/drafts/**/*"] },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    // Unreviewed animations stay out of every production build.
    resolveAlias: process.env.NODE_ENV === "production" ? { "@/components/explainer/scenes": "./src/components/explainer/no-scenes.ts" } : {},
    // Older copies of this app sit in the parent folders. Look no higher.
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
