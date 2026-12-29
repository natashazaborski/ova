import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { METHOD_IDS } from "@/lib/content/ids";
import type { Release } from "@/lib/handoff/release";
import { makeLibrary } from "./fixture";

/** A made-up library that claims approval. It holds no medical content. */
export function makeApproved() {
  const library = makeLibrary();
  return {
    ...library,
    status: "approved",
    publishable: true,
    clinicalReview: "Fixture",
    methods: library.methods.map((m) => ({ ...m, status: "approved", reviewedBy: "Fixture reviewer", reviewedAt: "2026-01-02" })),
  };
}
type Change = { hash?: string; edit?: (release: Release) => void };
/** Writes the pair of files a release needs, as someone approving would. */
export function writeRelease(folder: string, { hash, edit }: Change = {}) {
  mkdirSync(folder, { recursive: true });
  const text = JSON.stringify(makeApproved());
  writeFileSync(path.join(folder, "library.json"), text);
  const release: Release = {
    schemaVersion: 1,
    librarySha256: hash ?? createHash("sha256").update(text).digest("hex"),
    guides: Object.fromEntries(METHOD_IDS.map((id) => [id, { status: "published" as const, approvedBy: "Fixture reviewer", approvedAt: "2026-01-02", expiresAt: "2099-01-01", illustration: true, sources: true }])),
    questions: ["Fixture question?"],
  };
  edit?.(release);
  writeFileSync(path.join(folder, "take-home.json"), JSON.stringify(release));
}
