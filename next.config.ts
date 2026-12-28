import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
