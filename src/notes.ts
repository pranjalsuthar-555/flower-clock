// notes.ts: the page's way to talk to the notes file (kept by notes.rs, on this computer only).

import { invoke } from "@tauri-apps/api/core";

// A meeting whose box is open or waiting.
export interface Waiting {
  id: number;
  name: string; //       the meeting's title ("" if it has none)
  startedMs: number;
  endedMs: number;
  hour: number; //       the hour it started (picks the flower)
  people: string[];
  last: boolean; //      the last meeting of the day: this box also carries the end-of-day questions
}

export interface Drawers {
  decided: string[];
  todo: string[];
  people: string[];
  money: string[];
  feelings: string[];
}

export interface SaveResult {
  drawers: Drawers | null; // the sorted lines (the simple rules always sort, so this is normally set)
  sortedBy: "rules" | "ai"; // "rules" without an API key, "ai" with one
  reason: string | null; //   why the AI was not used when a key is set: "bad-key", "offline" or "failed"
}

export const nextWaiting = () => invoke<Waiting | null>("note_next_waiting");
export const saveNote = (id: number, body: string, feeling: string) =>
  invoke<SaveResult>("note_save", { id, body, feeling });

// The drawers in the order they are shown, with their names.
export const DRAWER_NAMES: [keyof Drawers, string][] = [
  ["decided", "Decided"],
  ["todo", "To do"],
  ["people", "People"],
  ["money", "Money"],
  ["feelings", "Feelings"],
];

// What the box asks, with a long title shortened.
export function boxQuestion(name: string): string {
  const clean = name.trim();
  if (!clean) return "What's in your head about that meeting?";
  const short = clean.length > 32 ? `${clean.slice(0, 31).trimEnd()}...` : clean;
  return `What's in your head about ${short}?`;
}

// The sorted lines to show under the box: one entry per non-empty drawer, at most 8 lines in all.
export function sortedLines(d: Drawers): { drawer: string; text: string }[] {
  const lines: { drawer: string; text: string }[] = [];
  for (const [key, name] of DRAWER_NAMES) {
    for (const text of d[key] ?? []) lines.push({ drawer: name, text });
  }
  return lines.slice(0, 8);
}
