// sun.ts: sunset for the person's city, worked out on this computer (SunCalc, no internet),
// and the soft sunset glow the closing flower takes on when the workday ends near sunset.

import { getTimes } from "suncalc";
import { cityById } from "./cities";
import { parseTime } from "./profile";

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

// ------------------------------------------------------------ colour softening
const GLOW_COLOUR = "#ffa05c"; // warm sunset orange
const MAX_MIX = 0.38; //          even at full strength the flower stays itself

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}

// Move every palette colour a little toward the sunset glow.
// Every colour moves by the same amount, so the picture stays flat: no gradient.
export function glowPalette(palette: Record<string, string>, strength: number): Record<string, string> {
  if (strength <= 0) return palette;
  const mix = Math.min(1, strength) * MAX_MIX;
  const [gr, gg, gb] = hexToRgb(GLOW_COLOUR);
  const out: Record<string, string> = {};
  for (const [letter, hex] of Object.entries(palette)) {
    const [r, g, b] = hexToRgb(hex);
    out[letter] = rgbToHex(r + (gr - r) * mix, g + (gg - g) * mix, b + (gb - b) * mix);
  }
  return out;
}
