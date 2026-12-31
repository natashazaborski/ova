import { z } from "zod";
import { METHOD_IDS, type MethodId } from "../content/ids";
import type { TargetId } from "../visual/registry";
import type { VoiceMode } from "../voice/types";
import type { CareKind } from "./care";
import { SUGGESTIBLE, type Suggestible } from "./commands";

/** Shared by the browser and the server. It carries no draft wording. */

/** What a question can be about. The labels are Ova's own headings. */
export const TOPICS = {
  how: "How it works",
  delivery: "How it gets in",
  ovulation: "Releasing an egg",
  mucus: "Fluid at the cervix",
  lining: "Uterine lining",
  device: "The device",
  periods: "Periods",
  hormones: "Hormones",
  effectiveness: "How well it works",
  sideEffects: "Side effects and risks",
  eligibility: "Who should check first",
  sti: "STI protection",
  missed: "Missed or late",
  medicines: "Other medicines",
  duration: "How long it lasts",
  benefits: "What you might like",
  tradeoffs: "What can be tricky",
  pain: "Pain",
  what: "What it is",
} as const;
export type TopicId = keyof typeof TOPICS;
export const TOPIC_IDS = Object.keys(TOPICS) as [TopicId, ...TopicId[]];

/** Thirty seconds of speech fits. */
export const MAX_QUESTION = 500;
export const MAX_PHRASE = 200;
/** Longer than any answer Ova gives. */
export const MAX_ANSWER = 900;
/** How far back a conversation is remembered. */
export const MAX_HISTORY = 4;

const method = z.enum(METHOD_IDS);

/** What the last answer was about, in names only. It lasts as long as the open page. */
const lastSchema = z.strictObject({
  methods: z.array(method).max(2),
  basis: z.enum(["typical", "correct"]).nullable(),
  form: z.enum(["percent", "people"]).nullable(),
  /** What it rested on. */
  facts: z.array(z.string().max(80)).max(8),
  depth: z.enum(["simple", "science"]),
});
export type Last = z.infer<typeof lastSchema>;

export const contextSchema = z.strictObject({
  page: z.enum(["guide", "compare", "anatomy", "other"]),
  /** Methods whose figures and text are on the page now. */
  on: z.array(method).max(2),
  /** The two methods last compared, which may not be on this page. */
  pair: z.array(method).max(2),
  methodId: method.nullable(),
  /** An explainer ID such as "mini-pill.norethindrone". */
  variant: z.string().max(40).nullable(),
  topic: z.enum(TOPIC_IDS).nullable(),
  /** Text the visitor selected, or the name of a part they picked. */
  phrase: z.string().max(MAX_PHRASE).nullable(),
  last: lastSchema.optional(),
  /** Picture commands that would work now, for a model to suggest from. */
  can: z.array(z.enum(SUGGESTIBLE)).max(SUGGESTIBLE.length).optional(),
});
export type AskContext = z.infer<typeof contextSchema>;

export const askRequestSchema = z.strictObject({
  question: z.string().trim().min(1).max(MAX_QUESTION),
  context: contextSchema,
  mode: z.enum(["local", "groq"]),
  /** What was just said, oldest first. Held by the page only. Answers quoted from a guide are left out. */
  history: z.array(z.strictObject({ q: z.string().max(MAX_QUESTION), a: z.string().max(MAX_ANSWER).nullable() })).max(MAX_HISTORY).optional(),
});
export type AskRequest = z.infer<typeof askRequestSchema>;

/**
 * Everything an answer may do to the page. The server builds these from its
 * own registry, and the page can refuse any that do not fit.
 */
export type PageAction =
  | {
      type: "figure";
      id: string;
      name: string;
      methodId: MethodId | "cycle";
      explainerId: string | null;
      stepId: string | null;
      targetId: TargetId | null;
      /** True of every version, so stay on the one being shown. */
      anyVersion: boolean;
      /** Part to open in 3D. The two IUDs only. */
      solid: TargetId | null;
      /** Words of the picture label to point at. */
      point?: string;
    }
  | { type: "part"; id: string; name: string; targetId: TargetId }
  | { type: "row"; id: string; name: string; rowId: string }
  | { type: "link"; id: string; name: string; href: string };

export type Reference = { title: string; publisher: string; url: string };

export type Excerpt = {
  passageId: string;
  /** "Patch · What happens in your body" */
  source: string;
  text: string;
  /** "The patch", for answers about two methods or two kinds. */
  who: string | null;
  /** The same thing in fewer, easier words, when there is such a line. */
  plain: string | null;
  /** Where the original sentence is. */
  href: string;
  /** The same words as they appear on the page, for highlighting. */
  find: string[];
  references: Reference[];
};

export type Choice = { id: string; label: string; context: Partial<AskContext>; question?: string };

export type AskReply = {
  kind: "answer" | "clarify" | "unavailable" | "care" | "command";
  /** A picture command a model suggested. The page resolves and confirms it. */
  command: Suggestible | null;
  /** Set when the question is about someone's own body or choices. */
  care: CareKind | null;
  /** "groq" wrote it from Ova's facts, and it passed the checks. "local" quotes Ova. */
  via: "local" | "groq";
  /** Groq was asked but could not help, so this is the local answer. */
  fellBack: boolean;
  stage: "draft" | "reviewed" | null;
  /** Names the subject: "Patch · How it works". */
  about: string;
  message: string | null;
  /** A written answer, in a conversation. Null when Ova quotes itself. */
  chat: { text: string; /** Questions to offer next. */ next: string[]; /** Thanks or hello, so it needs no source. */ small: boolean } | null;
  excerpts: Excerpt[];
  deeper: Excerpt[];
  /** Open the extra detail straight away. */
  deep: boolean;
  note: string | null;
  action: PageAction | null;
  choices: Choice[];
  links: { label: string; href: string }[];
  context: AskContext;
};

export type AskStatus = { stage: "draft" | "reviewed" | null; groq: boolean; voice: VoiceMode; emergency: string | null };
