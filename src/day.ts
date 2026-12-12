// day.ts: where we are in the person's workday. Plain functions, no drawing, easy to test.

import { FRAME_COUNT } from "./pixel";
import { parseTime, type Profile } from "./profile";

export type Phase = "before" | "work" | "after";

// Minutes since midnight for a Date (local time).
export function minutesOf(now: Date): number {
  return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
}

// before the start time, during the workday, or after the end time.
export function phaseAt(now: Date, p: Pick<Profile, "start" | "end">): Phase {
  const t = minutesOf(now);
  const start = parseTime(p.start) ?? 9 * 60;
  const end = parseTime(p.end) ?? 18 * 60;
  if (t < start) return "before";
  if (t >= end) return "after";
  return "work";
}

// How much of the workday is left: 1 at the start, 0 at the end.
export function remainingFraction(now: Date, p: Pick<Profile, "start" | "end">): number {
  const start = parseTime(p.start) ?? 9 * 60;
  const end = parseTime(p.end) ?? 18 * 60;
  if (end <= start) return 0;
  const left = (end - minutesOf(now)) / (end - start);
  return Math.min(1, Math.max(0, left));
}

// Which picture of the flower to show for the time left.
// Full day left = fully open (last frame). The last minutes = still a little open (frame 2),
// because the slow closing at the end time is what finishes the flower.
export const LOWEST_WORK_FRAME = 2;

export function workFrame(remaining: number): number {
  const top = FRAME_COUNT - 1;
  return Math.round(LOWEST_WORK_FRAME + (top - LOWEST_WORK_FRAME) * remaining);
}

// "2026-12-12" in local time. Used to save one answer per day.
export function dayKey(now: Date): string {
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${m}-${d}`;
}

// If the person keeps working after the end time, the closed flower is dimmed a little.
export const DIM_ALPHA = 0.62;

// "9:58" for a time on the card (no leading zero on the hour).
export function clockText(now: Date): string {
  return `${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`;
}

// "09:00" from Settings -> "9:00".
export function plainTime(hhmm: string): string {
  const [h, m] = hhmm.split(":");
  return `${Number(h)}:${m}`;
}
