"use client";

import { useSyncExternalStore } from "react";

/** Appointment questions. In memory only: gone on reload, never sent. */
export type VisitQuestion = { id: number; text: string };

let questions: VisitQuestion[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const EMPTY: VisitQuestion[] = [];

function update(next: VisitQuestion[]) {
  questions = next;
  listeners.forEach((listener) => listener());
}

export function addQuestion(text: string) {
  const clean = text.trim();
  if (!clean || questions.some((q) => q.text === clean)) return;
  update([...questions, { id: nextId++, text: clean }]);
}
export const editQuestion = (id: number, text: string) =>
  update(questions.map((q) => (q.id === id ? { ...q, text } : q)));
export const removeQuestion = (id: number) => update(questions.filter((q) => q.id !== id));
export const clearQuestions = () => update([]);

export function useVisitQuestions() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => questions,
    () => EMPTY,
  );
}
