import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// `npm run test:voice` and `npm run test:ova:live` are the only things that call Groq.
export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Next resolves this marker itself; outside Next it is a no-op.
      "server-only": fileURLToPath(new URL("./tests/unit/server-only.ts", import.meta.url)),
    },
  },
  test: { include: [mode === "release" ? "tests/release/**/*.test.ts" : mode === "live-voice" ? "tests/live/voice.test.ts" : mode === "live-ova" ? (process.env.PROBE ? "tests/live/probe10a.test.ts" : "tests/live/ova.test.ts") : mode === "ova" ? "tests/ova/**/*.test.ts" : "tests/unit/**/*.test.ts"] },
}));
