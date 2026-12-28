import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev badge covers the phone navigation. Errors still show an overlay.
  devIndicators: false,
  // Belt and braces: drafts are never bundled, and never traced for deployment.
  outputFileTracingExcludes: { "/*": ["./content/drafts/**/*"] },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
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
