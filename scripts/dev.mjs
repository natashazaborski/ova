/**
 * `npm run dev`. Next cannot read an .env.local saved as UTF-16, which is what
 * some Windows editors do. Every setting is then silently missing, and Ask
 * Ova quietly answers without its AI. This reads the file as it is, passes the
 * values on in memory, and never changes or prints it.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const env = { ...process.env };
if (existsSync(".env.local")) {
  const bytes = readFileSync(".env.local");
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    let count = 0;
    for (const [, name, , quoted, bare] of bytes.toString("utf16le").matchAll(/^\uFEFF?[ \t]*([A-Z][A-Z0-9_]*)[ \t]*=[ \t]*(?:(["'])(.*?)\2|([^\r\n#]*?))[ \t]*$/gm))
      if (!(name in process.env)) {
        env[name] = quoted ?? bare ?? "";
        count += 1;
      }
    console.log(`.env.local is saved as UTF-16, so Ova read its ${count} settings itself. Saving it as UTF-8 would also work.`);
  }
}
const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", ...process.argv.slice(2)], { stdio: "inherit", env });
next.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => next.kill(signal));
