import type { TakeHome, TakeHomeMethod } from "./take-home";

/**
 * Made-up, nonmedical content for testing the handout, the QR code and
 * printing before any guide is approved. Local development only.
 */
const item = (key: string, title: string, other: string): TakeHomeMethod => ({
  key,
  art: null,
  title,
  summary: `A made-up ${title.toLowerCase()} for testing this page.`,
  plain: null,
  hormones: "Not a medical item",
  benefits: ["Sample benefit one", "Sample benefit two, with a longer line that wraps onto a second row when printed"],
  tradeoffs: ["Sample trade-off one", `Not the same as a ${other.toLowerCase()}`],
  cycle: "Sample line",
  effects: null, measures: [{ label: null, value: "3 to 4" }],
  longTerm: [],
  warnings: "- COMMON: sample note, about 1 in 10.\n- RARE: another sample note, about 1 in 1,000.",
  check: "**Check first if you:** are testing a printer; are testing a camera; or are testing a phone screen.",
  extra: [],
  sources: ["Sample source. Made up for testing."],
  reviewer: "Sample reviewer",
  reviewed: "2026-01-01",
  expires: "2099-01-01",
});
export const SAMPLE: TakeHome = {
  stage: "sample",
  title: "Blue teapot and Green teapot",
  methods: [item("blue", "Blue teapot", "Green teapot"), item("green", "Green teapot", "Blue teapot")],
  purposeNote: null,
  emergency: "Sample safety paragraph. The real guide shows its approved safety text here.",
  sti: "Sample shared line.",
  frequency: "Sample line that explains the words common and rare.",
  disclaimer: "Sample only. Not medical information.",
  questions: ["Sample question one?", "Sample question two?"],
};
/** Reserved for examples, so it can never lead anywhere. */
export const SAMPLE_URL = "https://ova-sample.example/take-home/sample";
