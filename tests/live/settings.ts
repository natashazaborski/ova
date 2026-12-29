import { existsSync, readFileSync } from "node:fs";

/** Reads .env.local for the opt-in live tests, UTF-16 or UTF-8. Prints nothing. */
export function fileSettings(): NodeJS.ProcessEnv {
  if (!existsSync(".env.local")) return process.env;
  const bytes = readFileSync(".env.local");
  const text = bytes[0] === 0xff && bytes[1] === 0xfe ? bytes.toString("utf16le") : bytes.toString("utf8");
  const found = Object.fromEntries([...text.matchAll(/^\uFEFF?\s*([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/gm)].map((m) => [m[1], m[2]]));
  return { ...process.env, ...found, NODE_ENV: "development" };
}
