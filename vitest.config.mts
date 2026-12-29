import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// `npm run test:groq` and `npm run test:voice` are the only things that call Groq.
export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Next resolves this marker itself; outside Next it is a no-op.
      "server-only": fileURLToPath(new URL("./tests/unit/server-only.ts", import.meta.url)),
    },
  },
  test: { include: [mode === "live" ? "tests/live/groq.test.ts" : mode === "release" ? "tests/release/**/*.test.ts" : mode === "live-voice" ? "tests/live/voice.test.ts" : "tests/unit/**/*.test.ts"] },
}));
