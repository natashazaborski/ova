/** Loads the app's own TypeScript, so the audit reads what the site reads. */
import path from "node:path";
import { createServer } from "vite";

export async function openApp(root = process.cwd()) {
  const server = await createServer({
    root, configFile: false, logLevel: "error", appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { "@": path.join(root, "src"), "server-only": path.join(root, "tests/unit/server-only.ts") } },
  });
  return { load: (file) => server.ssrLoadModule(`/${file}`), close: () => server.close() };
}
