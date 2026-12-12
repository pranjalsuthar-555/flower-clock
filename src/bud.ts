// bud.ts: how a bud grows before a meeting, and the small "their time" line under it.
// Pure functions only (no screen, no clock), so they can be tested.

import { FRAME_COUNT } from "./pixel";

export const LEAD_MS = 10 * 60 * 1000; //  the bud starts growing this long before the meeting
export const HOLD_MS = 20 * 1000; //       after the meeting starts, the open flower stays this long

// Which of the flower's frames to show, `msToStart` before the meeting begins.
// Frame 0 (closed bud) at 10 minutes out, the last frame (fully open) when it starts.
// The frames are spread evenly, so each one lasts about two minutes.
export function budFrame(msToStart: number): number {
  const last = FRAME_COUNT - 1;
  const progress = 1 - Math.min(LEAD_MS, Math.max(0, msToStart)) / LEAD_MS; // 0 .. 1
  return Math.min(last, Math.round(progress * last));
}

// The clock in another time zone, as plain wall-clock numbers.
function wallClock(ms: number, zone: string): { day: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

// "12:00 PM Berlin" when the meeting's time zone shows a different clock from yours, or null.
// `zone` is the meeting's own time zone (like "Europe/Berlin"); `myZone` is yours.
export function zoneLabel(startMs: number, zone: string | null | undefined, myZone: string): string | null {
  if (!zone) return null;
  try {
    const mine = wallClock(startMs, myZone);
    const theirs = wallClock(startMs, zone);
    if (mine.day === theirs.day && mine.time === theirs.time) return null; // the same clock: say nothing
    const time = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(startMs));
    const city = zone.split("/").pop()!.replace(/_/g, " ");
    return `${time} ${city}`;
  } catch {
    return null; // a time zone name we don't know: show nothing rather than guess
  }
}
