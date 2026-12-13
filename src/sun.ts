// sun.ts: sunset for the person's city, worked out on this computer (SunCalc, no internet),
// and the soft sunset glow the closing flower takes on when the workday ends near sunset.

import { getTimes } from "suncalc";
import { cityById } from "./cities";
import { parseTime } from "./profile";
import { COLOUR, dotted } from "./pixel";

// Sunset today in the city, or null if the city is unknown (or the sun never sets there today).
export function sunsetFor(cityId: string, day: Date): Date | null {
  const city = cityById(cityId);
  if (!city) return null;
  const t = getTimes(day, city.lat, city.lon).sunset;
  return t instanceof Date && !Number.isNaN(t.getTime()) ? t : null;
}

// How far "near sunset" reaches: a workday ending within this many minutes of sunset gets some glow.
export const GLOW_REACH_MIN = 60;

// 0 = no glow ... 1 = the workday ends exactly at sunset.
export function glowStrength(endMinutes: number, sunset: Date | null): number {
  if (!sunset) return 0;
  const sunsetMinutes = sunset.getHours() * 60 + sunset.getMinutes();
  const gap = Math.abs(endMinutes - sunsetMinutes);
  return Math.max(0, 1 - gap / GLOW_REACH_MIN);
}

// Today's glow for this person (0 when no city is set).
export function todaysGlow(cityId: string, endText: string, day: Date): number {
  const end = parseTime(endText);
  if (end === null) return 0;
  return glowStrength(end, sunsetFor(cityId, day));
}

// ------------------------------------------------------------ the glow, as dots
// At sunset the light parts of the flower pick up hot pink dots: more of them the stronger the glow, never more
// than 4 of every 16 squares, so the flower stays itself. No new colour and no gradient.
const GLOW_LETTERS = ["P", "S", "C", "W"];
const MAX_DOTS = 4;

export function glowPalette(palette: Record<string, string>, strength: number): Record<string, string> {
  if (strength <= 0) return palette;
  const level = Math.max(1, Math.round(Math.min(1, strength) * MAX_DOTS));
  const out: Record<string, string> = { ...palette };
  for (const letter of GLOW_LETTERS) if (palette[letter] && !palette[letter].includes("|")) out[letter] = dotted(palette[letter], COLOUR.hot, level);
  return out;
}
