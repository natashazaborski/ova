import type { AskContext, PageAction } from "@/lib/ask/types";
import type { FigureOrder, SceneInfo } from "@/lib/ask/commands";
import type { MethodId } from "@/lib/content/ids";

export type AskPageInfo = { kind: AskContext["page"]; methods: { id: MethodId; title: string }[]; /** "Back to comparison" */ back: string };

/** The part of the page a question is about, read from the page itself. */
export type AskPlace = { section: HTMLElement; methodId: MethodId | null; topic: AskContext["topic"] };

/**
 * What an existing figure lets Ask Ova do. The figures keep their own state
 * and clocks. This is only a way to ask them.
 */
export type AskFigure = {
  key: string;
  element: () => HTMLElement | null;
  /** "now": a still change in the current picture. "switch": needs a click. */
  fit: (action: PageAction) => "now" | "switch" | null;
  show: (action: PageAction) => void;
  play?: (action: PageAction) => void;
  solid?: (action: PageAction) => (() => void) | null;
  /** What is on show, in IDs and names, for "zoom in on that". */
  scene: () => SceneInfo;
  order: (order: FigureOrder) => void;
  /** Changes when the visitor moves the figure themselves. */
  mark: () => string;
  save: () => () => void;
};

export type OpenRequest = {
  methodId?: MethodId | null;
  topic?: AskContext["topic"];
  phrase?: string | null;
  variant?: string | null;
  trigger?: HTMLElement | null;
  /** Where on screen the words are, so the box can open beside them. */
  anchor?: DOMRect | null;
  /** Leaves the selected words selected, instead of moving to the input. */
  keep?: boolean;
};
