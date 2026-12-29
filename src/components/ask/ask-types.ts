import type { AskContext, PageAction } from "@/lib/ask/types";
import type { FigureOrder, SceneInfo } from "@/lib/ask/commands";
import type { MethodId } from "@/lib/content/ids";

export type AskPageInfo = { kind: AskContext["page"]; methods: { id: MethodId; title: string }[]; /** "Back to comparison" */ back: string };

/** A place in the page where an answer can appear. */
export type AskSlot = { id: string; mount: HTMLElement; section: HTMLElement; methodId: MethodId | null; topic: AskContext["topic"]; label: string };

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

export type OpenRequest = { slotId?: string; methodId?: MethodId | null; topic?: AskContext["topic"]; phrase?: string | null; variant?: string | null; trigger?: HTMLElement | null };
