"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MAX_PHRASE, TOPIC_IDS, type TopicId } from "@/lib/ask/types";
import { isMethodId, type MethodId } from "@/lib/content/ids";
import { Icon } from "../icons";
import { useAsk } from "./ask-provider";

type Found = { text: string; x: number; y: number; methodId: MethodId | null | undefined; topic: TopicId | null | undefined };

/**
 * Offers a question about selected words. The browser's own selection, menu
 * and copying stay as they are, and nothing is sent until it is asked for.
 */
export function SelectionAsk() {
  const { open } = useAsk();
  const [found, setFound] = useState<Found | null>(null);

  useEffect(() => {
    let timer = 0;
    const read = () => {
      const selection = window.getSelection();
      const text = selection?.toString().replace(/\s+/g, " ").trim() ?? "";
      const node = selection?.rangeCount ? selection.getRangeAt(0).startContainer : null;
      const element = node instanceof Element ? node : node?.parentElement;
      if (!selection || selection.isCollapsed || !element || text.length < 2 || text.length > MAX_PHRASE || !/\p{L}/u.test(text) || !element.closest("#main") || element.closest("[data-ask-panel], [data-bare], input, textarea, select")) return setFound(null);
      const rects = selection.getRangeAt(0).getClientRects();
      const last = rects[rects.length - 1];
      if (!last) return setFound(null);
      const method = element.closest("[data-ask-method]")?.getAttribute("data-ask-method");
      const topic = element.closest("[data-ask-topic]")?.getAttribute("data-ask-topic");
      // Half of "cervical mucus" still means the whole term.
      const term = element.closest(".term")?.textContent?.trim();
      const first = rects[0];
      // Above for a mouse, where a definition may open below. Below for touch,
      // clear of the phone's own menu above the words.
      const above = window.matchMedia("(pointer: fine)").matches && first.top > 170;
      const width = document.documentElement.clientWidth;
      setFound({
        text: term && term.toLowerCase().includes(text.toLowerCase()) ? term : text,
        x: Math.min(width - 96, Math.max(96, last.left + last.width / 2)) + window.scrollX,
        y: (above ? first.top - 54 : last.bottom + 10) + window.scrollY,
        methodId: isMethodId(method) ? method : undefined,
        topic: TOPIC_IDS.find((t) => t === topic),
      });
    };
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, 180);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setFound(null);
    document.addEventListener("selectionchange", later);
    // Words may have been selected while the page was still loading.
    later();
    document.addEventListener("keydown", key);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", later);
      document.removeEventListener("keydown", key);
    };
  }, []);

  if (!found) return null;
  return createPortal(
    <button
      type="button"
      data-ask-selection
      // Keep the selection while the button is pressed.
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => {
        const { text, methodId, topic } = found;
        const origin = window.getSelection()?.anchorNode?.parentElement?.closest<HTMLElement>("[tabindex], a, button") ?? null;
        setFound(null);
        open({ phrase: text, trigger: origin, anchor: window.getSelection()?.rangeCount ? window.getSelection()!.getRangeAt(0).getBoundingClientRect() : null, ...(methodId !== undefined ? { methodId } : {}), ...(topic !== undefined ? { topic } : {}) });
      }}
      className="btn btn-primary absolute z-40 -translate-x-1/2 shadow-panel"
      style={{ left: found.x, top: found.y, minHeight: 44, paddingInline: 18 }}
    >
      <Icon name="ask" className="size-[18px]" /> Ask about this
    </button>,
    document.body,
  );
}

/** Places where a double click already means something else. */
const LEAVE = "[data-ask-panel], [data-bare], input, textarea, select, [contenteditable], .scrubber, .explainer-bar, canvas";

/**
 * Double-clicking a word, a label on a drawing or a method opens Ask Ova right
 * there. It only listens: the browser still selects, copies, scrolls and zooms
 * as usual, and nothing is sent.
 */
export function DoubleClickAsk() {
  const { open } = useAsk();
  useEffect(() => {
    const ask = (e: MouseEvent) => {
      const element = e.target instanceof Element ? e.target : null;
      if (!element?.closest("#main") || element.closest(LEAVE)) return;
      const object = element.closest<HTMLElement>("[data-ask-object]"), term = element.closest<HTMLElement>("[data-term]");
      // Other buttons and links keep their own double click.
      if (!object && !term && element.closest("a, button, summary, [role=button]")) return;
      const selection = window.getSelection();
      const words = selection?.toString().replace(/\s+/g, " ").trim() ?? "";
      const phrase = object?.dataset.askObject ?? term?.textContent?.trim() ?? words;
      if (!/\p{L}/u.test(phrase) || phrase.length > MAX_PHRASE) return;
      const target = object ?? term ?? element;
      const method = target.closest("[data-ask-method]")?.getAttribute("data-ask-method");
      const topic = target.closest("[data-ask-topic]")?.getAttribute("data-ask-topic");
      const anchor = object ?? term ? (object ?? term)!.getBoundingClientRect() : selection?.rangeCount ? selection.getRangeAt(0).getBoundingClientRect() : null;
      open({ phrase, anchor, trigger: target instanceof HTMLElement ? target : null, keep: !object, topic: TOPIC_IDS.find((t) => t === topic) ?? null, ...(isMethodId(method) ? { methodId: method } : {}) });
    };
    document.addEventListener("dblclick", ask);
    return () => document.removeEventListener("dblclick", ask);
  }, [open]);
  return null;
}
