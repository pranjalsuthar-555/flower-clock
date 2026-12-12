// herbariumPages.ts: the pages of the herbarium. Plain functions, no drawing, so they are easy to test.
//
// A page is one day: the arrangement from the vase, and each stem labelled with its meeting and its sorted notes.
// Friday also gets a page for the whole week. A search finds notes by person, word or drawer.
// Everything here works on notes that live on this computer only.

import { invoke } from "@tauri-apps/api/core";
import { dayKey } from "./day";
import { DRAWER_NAMES, type Drawers } from "./notes";
import { SEASON_STEM_ID, type HourCount, type StemRow, type StemView } from "./stems";
import { GUIDES, guidesFilled, plant, type Placed } from "./vaseShape";

// A meeting and what was written about it (from the notes file).
export interface HerbNote {
  id: number;
  name: string;
  startedMs: number;
  endedMs: number;
  hour: number;
  people: string[];
  feeling: string;
  body: string;
  status: string; // "waiting" (no note written yet) or "saved"
  drawers: Drawers | null;
}

export const herbariumNotes = () => invoke<HerbNote[]>("herbarium_notes");

export const toRow = (n: HerbNote): StemRow => ({ id: n.id, startedMs: n.startedMs, endedMs: n.endedMs, hour: n.hour, feeling: n.feeling });

// How many meetings there have been at each hour (a kind used often grows a second bloom).
export function hourCounts(notes: HerbNote[]): HourCount[] {
  const counts = new Map<number, number>();
  for (const n of notes) counts.set(n.hour, (counts.get(n.hour) ?? 0) + 1);
  return [...counts].map(([hour, count]) => ({ hour, count }));
}

// ------------------------------------------------------------ the lines of a note
export interface Line {
  key: keyof Drawers;
  drawer: string; // "To do"
  text: string;
}

export function linesOf(n: HerbNote): Line[] {
  if (!n.drawers) return [];
  const out: Line[] = [];
  for (const [key, drawer] of DRAWER_NAMES) for (const text of n.drawers[key] ?? []) out.push({ key, drawer, text });
  return out;
}

// ------------------------------------------------------------ pages
export interface DayPage {
  key: string; //      "2026-12-11"
  date: Date; //       noon on that day
  notes: HerbNote[]; // oldest meeting first
}

const noonOf = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};

// One page per day that had a meeting, newest day first.
export function dayPages(notes: HerbNote[]): DayPage[] {
  const byDay = new Map<string, HerbNote[]>();
  for (const n of notes) {
    const key = dayKey(new Date(n.endedMs));
    byDay.set(key, [...(byDay.get(key) ?? []), n]);
  }
  return [...byDay]
    .map(([key, list]) => ({ key, date: noonOf(key), notes: list.sort((a, b) => a.startedMs - b.startedMs || a.id - b.id) }))
    .sort((a, b) => (a.key < b.key ? 1 : -1));
}

export interface WeekPage {
  key: string; //       the Friday of the week, "2026-12-11"
  monday: Date;
  days: DayPage[]; //   Monday first
}

export function mondayOf(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

// A week page appears from its Friday on (so this week's page shows up on Friday, and every older week has one).
export function weekPages(pages: DayPage[], today: Date): WeekPage[] {
  const weeks = new Map<string, DayPage[]>();
  for (const p of pages) {
    const monday = dayKey(mondayOf(p.date));
    weeks.set(monday, [...(weeks.get(monday) ?? []), p]);
  }
  const todayKey = dayKey(today);
  const out: WeekPage[] = [];
  for (const [mondayKey, days] of weeks) {
    const monday = noonOf(mondayKey);
    const friday = new Date(monday);
    friday.setDate(friday.getDate() + 4);
    const key = dayKey(friday);
    if (key > todayKey) continue; // before Friday the week is still being made
    out.push({ key, monday, days: days.sort((a, b) => (a.key < b.key ? -1 : 1)) });
  }
  return out.sort((a, b) => (a.key < b.key ? 1 : -1));
}

export type PageItem = { kind: "day"; page: DayPage } | { kind: "week"; week: WeekPage };

// Everything in one list, newest first; a week page sits just above its Friday.
export function allPages(notes: HerbNote[], today: Date): PageItem[] {
  const days = dayPages(notes);
  const items: { sort: string; item: PageItem }[] = [
    ...days.map((page) => ({ sort: page.key, item: { kind: "day", page } as PageItem })),
    ...weekPages(days, today).map((week) => ({ sort: `${week.key}~`, item: { kind: "week", week } as PageItem })),
  ];
  return items.sort((a, b) => (a.sort < b.sort ? 1 : -1)).map((x) => x.item);
}

// ------------------------------------------------------------ the arrangement of a page
// Spots for stems beyond the three lines, when a day was never arranged by hand.
const EXTRA_SPOTS: [number, number][] = [[40, 14], [27, 16], [45, 25], [19, 21], [56, 12], [12, 27]];

// Stems you did not place yourself are set down gently: the first three on the lines of ikebana
// (shin, soe, hikae), the rest on quiet spots. The season's own stem is only shown if you placed it.
export function autoArrange(stems: StemView[], placed: Record<string, Placed>): Record<string, Placed> {
  const out: Record<string, Placed> = {};
  for (const s of stems) if (placed[s.id]) out[s.id] = placed[s.id];
  const taken = () => Object.values(out).map((p) => p.pin);
  const heads = () => Object.values(out).map((p) => ({ x: p.hx, y: p.hy }));
  for (const s of stems) {
    if (out[s.id] || s.id === SEASON_STEM_ID) continue;
    const filled = guidesFilled(heads());
    let spot: { x: number; y: number } | undefined = GUIDES.find((g) => !filled[g.id]);
    if (!spot) {
      const found = EXTRA_SPOTS.find(([x, y]) => heads().every((h) => Math.hypot(h.x - x, h.y - y) > 6));
      spot = found ? { x: found[0], y: found[1] } : { x: 30 + (Object.keys(out).length * 3) % 20, y: 10 + (Object.keys(out).length % 4) * 3 };
    }
    out[s.id] = plant(spot.x, spot.y, taken());
  }
  return out;
}

// ------------------------------------------------------------ searching
const DRAWER_WORDS: [keyof Drawers, string[]][] = [
  ["decided", ["decided", "decisions", "decision"]],
  ["todo", ["to do", "to-do", "todos", "todo"]],
  ["people", ["people", "person"]],
  ["money", ["money"]],
  ["feelings", ["feelings", "feeling"]],
];

export interface Hit {
  note: HerbNote;
  lines: Line[]; //          the lines that matched (or the note's own lines when a person or word matched elsewhere)
  snippet: string | null; // a few words of the note itself, when no sorted line matched
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Finds notes by person ("Lena"), word ("invoice") or drawer ("To do"), or a mix ("to do Lena").
export function searchNotes(notes: HerbNote[], query: string): Hit[] {
  let rest = query.trim().toLowerCase();
  if (!rest) return [];
  const wanted = new Set<keyof Drawers>();
  for (const [key, words] of DRAWER_WORDS) {
    for (const w of words) {
      const re = new RegExp(`(^|[^a-z])${escape(w)}(?![a-z])`);
      if (re.test(rest)) {
        wanted.add(key);
        rest = rest.replace(re, "$1 ");
      }
    }
  }
  const tokens = rest.split(/\s+/).filter(Boolean);
  const hits: Hit[] = [];
  for (const note of notes) {
    const all = linesOf(note);
    const lines = wanted.size > 0 ? all.filter((l) => wanted.has(l.key)) : all;
    if (wanted.size > 0 && lines.length === 0) continue;
    const hay = [note.name, ...note.people, note.body, ...lines.map((l) => l.text)].join("\n").toLowerCase();
    if (!tokens.every((t) => hay.includes(t))) continue;
    if (tokens.length === 0 && wanted.size === 0) continue;
    const matching = tokens.length === 0 ? lines : lines.filter((l) => tokens.some((t) => l.text.toLowerCase().includes(t)));
    // Asked for a drawer plus a person or word: if the word is elsewhere in the note, still show that drawer's lines.
    const shown = matching.length === 0 && wanted.size > 0 ? lines : matching;
    const bodyAt = tokens.length > 0 ? note.body.toLowerCase().indexOf(tokens[0]) : -1;
    const snippet =
      shown.length === 0 && bodyAt >= 0
        ? `${bodyAt > 20 ? "..." : ""}${note.body.slice(Math.max(0, bodyAt - 20), bodyAt + 60).trim()}${note.body.length > bodyAt + 60 ? "..." : ""}`
        : null;
    hits.push({ note, lines: shown.length > 0 || snippet ? shown : lines.slice(0, 3), snippet });
  }
  return hits.sort((a, b) => b.note.endedMs - a.note.endedMs);
}

// ------------------------------------------------------------ "last time" on the bud
export const LAST_TIME_LINES = 2;

export interface LastTime {
  person: string;
  lines: string[];
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// For the first guest you have met before: the newest Decided and To do lines from meetings with them.
export function lastTimeLines(notes: HerbNote[], people: string[], limit = LAST_TIME_LINES): LastTime | null {
  for (const person of people) {
    const met = notes.filter((n) => n.drawers && n.people.some((p) => same(p, person))).sort((a, b) => b.endedMs - a.endedMs);
    const lines: string[] = [];
    for (const n of met) {
      for (const text of [...(n.drawers!.decided ?? []), ...(n.drawers!.todo ?? [])]) {
        if (lines.length < limit && !lines.includes(text)) lines.push(text);
      }
      if (lines.length >= limit) break;
    }
    if (lines.length > 0) return { person, lines };
  }
  return null;
}
