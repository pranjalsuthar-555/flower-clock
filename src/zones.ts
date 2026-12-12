// zones.ts: the people and places you work with, and what time it is for them.
// Everything here uses the computer's own time zone data (the built-in Intl). No web service, nothing is looked up online.

import { parseTime } from "./profile";

export interface Person {
  name: string;
  city: string; //  as typed: "Berlin"
  zone: string; //  an IANA time zone, "Europe/Berlin" ("" until one is found or picked)
  start: string; // "HH:MM" local to them, when they start working
  end: string; //   "HH:MM" local to them, when they stop
}

export const MAX_PEOPLE = 5;
export const DEFAULT_START = "09:00";
export const DEFAULT_END = "18:00";

export const newPerson = (): Person => ({ name: "", city: "", zone: "", start: DEFAULT_START, end: DEFAULT_END });

// ------------------------------------------------ finding the time zone of a city
// Most cities are a time zone of their own (Europe/Berlin). Big cities that share a zone with another one,
// or are known by another name, are listed here. Anything else can be picked from the computer's list.
const ALIASES: Record<string, string> = {
  delhi: "Asia/Kolkata", "new delhi": "Asia/Kolkata", mumbai: "Asia/Kolkata", bombay: "Asia/Kolkata",
  bengaluru: "Asia/Kolkata", bangalore: "Asia/Kolkata", pune: "Asia/Kolkata", hyderabad: "Asia/Kolkata",
  chennai: "Asia/Kolkata", ahmedabad: "Asia/Kolkata", jaipur: "Asia/Kolkata", chandigarh: "Asia/Kolkata",
  india: "Asia/Kolkata",
  "new york": "America/New_York", nyc: "America/New_York", boston: "America/New_York", washington: "America/New_York",
  miami: "America/New_York", atlanta: "America/New_York", philadelphia: "America/New_York",
  chicago: "America/Chicago", houston: "America/Chicago", dallas: "America/Chicago", austin: "America/Chicago",
  "mexico city": "America/Mexico_City",
  "san francisco": "America/Los_Angeles", sf: "America/Los_Angeles", seattle: "America/Los_Angeles",
  portland: "America/Los_Angeles", "san diego": "America/Los_Angeles", "silicon valley": "America/Los_Angeles",
  "las vegas": "America/Los_Angeles", "palo alto": "America/Los_Angeles",
  denver: "America/Denver", "salt lake city": "America/Denver",
  montreal: "America/Toronto", ottawa: "America/Toronto",
  "sao paulo": "America/Sao_Paulo", rio: "America/Sao_Paulo", "rio de janeiro": "America/Sao_Paulo",
  london: "Europe/London", manchester: "Europe/London", edinburgh: "Europe/London", glasgow: "Europe/London",
  uk: "Europe/London",
  munich: "Europe/Berlin", frankfurt: "Europe/Berlin", hamburg: "Europe/Berlin", cologne: "Europe/Berlin",
  stuttgart: "Europe/Berlin", dusseldorf: "Europe/Berlin", germany: "Europe/Berlin",
  lyon: "Europe/Paris", marseille: "Europe/Paris", france: "Europe/Paris",
  barcelona: "Europe/Madrid", spain: "Europe/Madrid", milan: "Europe/Rome", naples: "Europe/Rome", italy: "Europe/Rome",
  geneva: "Europe/Zurich", basel: "Europe/Zurich", rotterdam: "Europe/Amsterdam", netherlands: "Europe/Amsterdam",
  gothenburg: "Europe/Stockholm", kyiv: "Europe/Kyiv", kiev: "Europe/Kyiv",
  "tel aviv": "Asia/Jerusalem", istanbul: "Europe/Istanbul",
  dubai: "Asia/Dubai", "abu dhabi": "Asia/Dubai",
  singapore: "Asia/Singapore", "hong kong": "Asia/Hong_Kong", shenzhen: "Asia/Shanghai", beijing: "Asia/Shanghai",
  guangzhou: "Asia/Shanghai", china: "Asia/Shanghai", taipei: "Asia/Taipei",
  tokyo: "Asia/Tokyo", osaka: "Asia/Tokyo", kyoto: "Asia/Tokyo", yokohama: "Asia/Tokyo", japan: "Asia/Tokyo",
  seoul: "Asia/Seoul", "ho chi minh city": "Asia/Ho_Chi_Minh", saigon: "Asia/Ho_Chi_Minh", hanoi: "Asia/Bangkok",
  "kuala lumpur": "Asia/Kuala_Lumpur", lahore: "Asia/Karachi", dhaka: "Asia/Dhaka",
  sydney: "Australia/Sydney", melbourne: "Australia/Melbourne", brisbane: "Australia/Brisbane",
  perth: "Australia/Perth", auckland: "Pacific/Auckland", "new zealand": "Pacific/Auckland",
  "cape town": "Africa/Johannesburg", johannesburg: "Africa/Johannesburg", "south africa": "Africa/Johannesburg",
  nairobi: "Africa/Nairobi", lagos: "Africa/Lagos", cairo: "Africa/Cairo",
};

// "Zürich", " São Paulo " -> "zurich", "sao paulo"
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[_\s]+/g, " ")
    .trim();

export function isZone(zone: string): boolean {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

// Every time zone this computer knows, sorted. (A short list is the fallback if the computer cannot say.)
export function allZones(): string[] {
  const asked = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
  const list = asked ? asked("timeZone") : [];
  const base = list.length > 0 ? list : ["UTC", "Europe/London", "Europe/Berlin", "America/New_York", "Asia/Kolkata", "Asia/Tokyo"];
  const set = new Set(base);
  for (const z of Object.values(ALIASES)) if (isZone(z)) set.add(z);
  return [...set].sort();
}

// The time zone for a city name, or null if the computer does not know one by that name.
export function zoneForCity(text: string): string | null {
  const typed = text.split(",")[0];
  const name = plain(typed);
  if (!name) return null;
  if (typed.includes("/") && isZone(typed.trim())) return typed.trim();
  if (ALIASES[name] && isZone(ALIASES[name])) return ALIASES[name];
  for (const zone of allZones()) {
    const last = plain(zone.split("/").pop() ?? "");
    if (last === name) return zone;
  }
  return null;
}

// "Europe/Berlin" -> "Berlin", "America/Argentina/Buenos_Aires" -> "Buenos Aires"
// Some computers still use the old name of a city in their list.
const MODERN_NAMES: Record<string, string> = { Calcutta: "Kolkata", Kiev: "Kyiv", Saigon: "Ho Chi Minh City", Rangoon: "Yangon", Katmandu: "Kathmandu" };
export const zoneCity = (zone: string) => {
  const city = (zone.split("/").pop() ?? zone).replace(/_/g, " ");
  return MODERN_NAMES[city] ?? city;
};

export const homeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

// ------------------------------------------------ what time is it there
// Minutes since midnight in a zone, and the day number there (to know if it is the day before or after).
export function localParts(ms: number, zone: string): { minute: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { minute: (get("hour") % 24) * 60 + get("minute"), day: Math.floor(Date.UTC(get("year"), get("month") - 1, get("day")) / 86400000) };
}

export const minuteOfDay = (ms: number, zone: string) => localParts(ms, zone).minute;

// "12:00 noon", "12:00 midnight", "10:30 PM", "7:05 AM"
export function words(minute: number): string {
  const h = Math.floor(minute / 60) % 24;
  const m = minute % 60;
  const mm = String(m).padStart(2, "0");
  if (m === 0 && h === 12) return "12:00 noon";
  if (m === 0 && h === 0) return "12:00 midnight";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mm} ${h < 12 ? "AM" : "PM"}`;
}

export const clockIn = (ms: number, zone: string) => words(minuteOfDay(ms, zone));

// Working hours as minutes. If the two times make no sense (the end is not after the start), 9 to 6 is used.
function hoursOf(start: string, end: string): [number, number] {
  const a = parseTime(start);
  const b = parseTime(end);
  return a !== null && b !== null && a < b ? [a, b] : [9 * 60, 18 * 60];
}

// Is it inside their working hours? (Open at the start minute, closed from the end minute.)
export function isOpen(minute: number, start: string, end: string): boolean {
  const [a, b] = hoursOf(start, end);
  return minute >= a && minute < b;
}

export const openAt = (p: Person, ms: number) => isOpen(minuteOfDay(ms, p.zone), p.start, p.end);

// The moment (in ms) their flower next opens or closes, counted from `ms`.
export function nextChange(p: Person, ms: number): { opens: boolean; at: number } {
  const here = minuteOfDay(ms, p.zone);
  const [a, b] = hoursOf(p.start, p.end);
  const open = isOpen(here, p.start, p.end);
  // always more than 0 minutes: at the start minute it is already open, at the end minute already closed
  const wait = open ? b - here : (a - here + 1440) % 1440;
  return { opens: !open, at: ms + wait * 60000 };
}

// The line that shows when you hover a flower: "Lena, Berlin: 12:00 noon now, closes at 10:30 PM your time".
// With a picked time it says "then" instead of "now".
export function hoverLine(p: Person, ms: number, home: string, picked: boolean): string {
  const who = [p.name, p.city].filter(Boolean).join(", ");
  const change = nextChange(p, ms);
  const verb = change.opens ? "opens" : "closes";
  return `${who}: ${clockIn(ms, p.zone)} ${picked ? "then" : "now"}, ${verb} at ${clockIn(change.at, home)} your time`;
}

// The moment `hhmm` (your time, today) in your own zone. Bad text gives null.
export function pickedMoment(hhmm: string, now: number, home: string): number | null {
  const target = parseTime(hhmm);
  if (target === null) return null;
  const here = minuteOfDay(now, home);
  const seconds = Math.floor(now / 1000) % 60;
  return now - seconds * 1000 + (target - here) * 60000;
}

// "4:30 PM India = 12:00 noon Berlin, 7:00 AM New York": one line to paste in a chat.
export function copyLine(ms: number, home: string, homeName: string, people: Person[]): string {
  const rest = people.map((p) => `${clockIn(ms, p.zone)} ${p.city || p.name}`).join(", ");
  return `${clockIn(ms, home)} ${homeName}${rest ? ` = ${rest}` : ""}`;
}

// ------------------------------------------------ the ring
// Noon is at the top and midnight at the bottom, like a sundial. Angles run clockwise from the top, in radians.
export const angleOf = (minute: number) => ((minute - 720) / 1440) * Math.PI * 2;

// When a person is open, as minutes of YOUR day: { from, to } (to may be smaller than from if it runs past your midnight).
export function openInYourDay(p: Person, ms: number, home: string): { from: number; to: number } {
  const there = minuteOfDay(ms, p.zone);
  const here = minuteOfDay(ms, home);
  const shift = (here - there + 1440) % 1440;
  const [a, b] = hoursOf(p.start, p.end);
  return { from: (a + shift) % 1440, to: (b + shift) % 1440 };
}
