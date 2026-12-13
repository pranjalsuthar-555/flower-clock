// profile.ts: everything the person tells the app about their day.
// It is saved on this computer only (see store.ts) and never sent anywhere.

import type { FlowerId } from "./flowers";

// How big the flower window is: Small 280, Medium 360 or Large 440 screen points.
// Every pixel must be a whole-number square on the real screen, so each size has one picture set per Windows
// screen scale (100%, 125%, 150%, 200%): [device pixels, grid, scale], where grid x scale = device pixels.
// The same list is in tools/pixelize/make_flowers.py, which draws the pictures.
export type WidgetSize = "small" | "medium" | "large";
export type PictureSet = [number, number, number];
export const WIDGET_SIZES: Record<WidgetSize, { label: string; px: number; sets: PictureSet[] }> = {
  small: { label: "Small", px: 280, sets: [[280, 140, 2], [350, 175, 2], [420, 140, 3], [560, 140, 4]] },
  medium: { label: "Medium", px: 360, sets: [[360, 120, 3], [450, 150, 3], [540, 135, 4], [720, 120, 6]] },
  large: { label: "Large", px: 440, sets: [[440, 110, 4], [550, 110, 5], [660, 110, 6], [880, 110, 8]] },
};

// The picture set for this screen: the biggest one that is not bigger than the window really is (in device pixels).
export function pictureSet(size: WidgetSize, ratio: number): PictureSet {
  const want = Math.round(WIDGET_SIZES[size].px * ratio);
  const sets = WIDGET_SIZES[size].sets;
  return [...sets].reverse().find((set) => set[0] <= want) ?? sets[0];
}

export interface Profile {
  start: string; //     "HH:MM", when the workday starts
  end: string; //       "HH:MM", when it ends
  name: string;
  relax: string[]; //   ids from RELAX_OPTIONS the person ticked
  ownWords: string; //  "What truly relaxes you?" in their own words
  people: string; //    names of people they want to spend evenings with, comma separated
  city: string; //      id from cities.ts, or "" if not chosen
  ageRange: string; //  one of AGE_RANGES, or "" (skipped)
  size: WidgetSize; //  how big the flower window is
}

export const DEFAULT_PROFILE: Profile = {
  start: "09:00",
  end: "18:00",
  name: "",
  relax: [],
  ownWords: "",
  people: "",
  city: "",
  ageRange: "",
  size: "medium",
};

// The list of things that can truly relax you, exactly as in the plan.
export const RELAX_OPTIONS: { id: string; label: string }[] = [
  { id: "food", label: "Good food" },
  { id: "walk", label: "A walk" },
  { id: "reading", label: "Reading" },
  { id: "film", label: "A drama or film" },
  { id: "music", label: "Music" },
  { id: "cooking", label: "Cooking" },
  { id: "craft", label: "A craft" },
  { id: "family", label: "Time with family" },
  { id: "friends", label: "Time with friends" },
  { id: "partner", label: "Time with my partner" },
  { id: "hobby", label: "A hobby group" },
];

export const AGE_RANGES = ["Under 25", "25 to 34", "35 to 44", "45 to 54", "55 to 64", "65 or over"];

// "09:30" -> 570 (minutes since midnight). Bad text gives null.
export function parseTime(text: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

// A workday must start before it ends.
export function isValidDay(p: Pick<Profile, "start" | "end">): boolean {
  const a = parseTime(p.start);
  const b = parseTime(p.end);
  return a !== null && b !== null && a < b;
}

// Names typed as "Mina, Dad and Kenji" -> ["Mina", "Dad", "Kenji"].
export function splitPeople(text: string): string[] {
  return text
    .split(/,|\band\b|&|\n/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

// ------------------------------------------------ the Linnaeus hours
// Opening flowers, by the minute of the day they open (Linnaeus, 1751).
const OPENING: { at: number; flower: FlowerId }[] = [
  { at: 6 * 60 + 30, flower: "hawksbeard" }, // pink hawksbeard, 6:30
  { at: 7 * 60, flower: "lily" }, //            white water lily, 7:00
  { at: 9 * 60, flower: "pimpernel" }, //       scarlet pimpernel, 9:00
  { at: 10 * 60, flower: "iceplant" }, //       ice plant, 10:00
];

// Closing flowers, by the minute of the day they close.
const CLOSING: { at: number; flower: FlowerId }[] = [
  { at: 17 * 60, flower: "lily" }, //   white water lily, 5pm
  { at: 19 * 60, flower: "poppy" }, //  Iceland poppy, 7pm
  { at: 20 * 60, flower: "daylily" }, // orange day lily, 8pm
];

// The flower of the latest opening hour at or before the start time.
// Before 6:30, the hawksbeard (the earliest riser).
export function openingFlower(start: string): FlowerId {
  const t = parseTime(start) ?? 9 * 60;
  let pick = OPENING[0].flower;
  for (const o of OPENING) if (o.at <= t) pick = o.flower;
  return pick;
}

// The closing flower nearest to the end time. A tie goes to the later flower.
export function closingFlower(end: string): FlowerId {
  const t = parseTime(end) ?? 18 * 60;
  let pick = CLOSING[0];
  for (const c of CLOSING) {
    if (Math.abs(c.at - t) <= Math.abs(pick.at - t)) pick = c;
  }
  return pick.flower;
}
