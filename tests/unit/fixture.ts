import { METHOD_IDS } from "@/lib/content/ids";

const hash = "0".repeat(64);

/** A made-up library with the real shape and no medical content. */
export function makeLibrary() {
  const files: string[] = [];
  const file = (name: string) => (files.push(name), name);
  const methods = METHOD_IDS.map((id, i) => ({
    id: id as string,
    order: i + 1,
    status: "draft",
    reviewedBy: null as string | null,
    reviewedAt: null as string | null,
    route: `/birth-controls/${id}`,
    proposedScene: "scene",
    comparisonMode:
      id === "emergency" ? "event-only" : id === "condoms" ? "separate-variants" : id === "permanent" ? "separate-time-horizons" : "annual-typical-use",
    displayDraft: {
      title: `Title ${id}`,
      summary: `Summary ${id}.`,
      hormoneFieldRaw: "Fixture",
      annualTypicalUseRaw: id === "condoms" ? "External 1, internal 2" : id === "permanent" ? "Under 3" : id === "hormonal-iud" ? "4 to 5" : "6",
      pros: ["- Good"],
      cons: ["- Bad", "- No STI protection"],
    },
    simple: {
      file: file(`${id}-simple.md`),
      heading: `Title ${id}`,
      intro: "Intro",
      sections: {
        Pros: "- Good",
        Cons: "- Bad\n- No STI protection",
        "Good to know (warnings)": "- RARE: something.",
        "Who should check first": "Ask.",
        "Effect on your cycle": "None",
      },
    },
    inDepth: {
      file: file(`${id}-deep.md`),
      heading: `Title ${id}`,
      intro: "",
      sections: {
        "How it works": `Same opening.\n\nOnly ${id}.`,
        "What happens in your body": "Text",
        "Why side effects happen": "- Text",
        "The numbers": "- 1 in 9 over 10 years.\n- Something yearly.",
        "Want to read more": "- Source",
        "Effect on your cycle": "None at all.",
      },
    },
  }));
  const library = {
    schemaVersion: 1,
    locale: "en-CA",
    status: "draft",
    publishable: false,
    clinicalReview: null as unknown,
    methods,
    cycle: {
      simple: { file: file("simple.md"), heading: "Cycle", intro: "One.\n\n1. Two", sections: {} },
      "in-depth": { file: file("in-depth.md"), heading: "Cycle", intro: "Deep", sections: { Phase: "Text" } },
    },
    sharedGuidance: {
      file: file("shared.md"),
      heading: "Shared",
      intro: [
        "How often: a",
        "GET EMERGENCY CARE b",
        "Some seizure and HIV medicines c",
        "Missed or late d",
        "Most methods do not protect against STIs e",
        "General education f",
        "Review note: g",
      ].join("\n\n"),
    },
    glossary: Array.from({ length: 27 }, (_, i) => ({ term: `term ${i}`, simple: "Plain", scientific: "Exact" })),
    sourceHashes: {} as Record<string, string>,
  };
  file("glossary.json");
  library.sourceHashes = Object.fromEntries(files.map((f) => [f, hash]));
  return library;
}
