// storage.ts: reads and saves the day files on this computer (nothing leaves it).
// The files live in %APPDATA%\FlowerClock and are handled by the Rust side (store.rs).

import { invoke } from "@tauri-apps/api/core";
import { DEFAULT_PROFILE, type Profile } from "./profile";
import { EMPTY_FEEDBACK, type Feedback } from "./ideas";
import type { Placed } from "./vaseShape";
import type { Rates } from "./money";
import type { Person } from "./zones";

// What one evening leaves behind. Only what the person typed, and the idea shown.
export interface DayRecord {
  promised: string; //  "Anything you promised today?"
  tomorrow: string; //  "What comes first tomorrow?"
  ideaId: string; //    the last idea shown ("" if none)
  ideaText: string;
  done: boolean; //     the evening card was finished or closed, so don't show it again today
  openedAt: string; //  "9:58", when the day's flower opened (empty if unknown)
  closedAt: string; //  "19:04", when it began to close
  meetings: number; //  how many meetings bloomed today (only the count, never a title)
  cardPath: string; //  where tonight's pressed flower card was saved
  pressedPath: string; // where the day's herbarium picture (safe to share) was saved ("" = not pressed yet)
}

export type DayLog = Record<string, DayRecord>; // key: "2026-12-12"

const EMPTY_DAY: DayRecord = {
  promised: "",
  tomorrow: "",
  ideaId: "",
  ideaText: "",
  done: false,
  openedAt: "",
  closedAt: "",
  meetings: 0,
  cardPath: "",
  pressedPath: "",
};
const KEEP_DAYS = 90; // older evenings are forgotten, so the file never grows without end

async function readJson<T>(name: string, fallback: T): Promise<T> {
  try {
    const text = await invoke<string>("read_store", { name });
    return text ? { ...fallback, ...JSON.parse(text) } : fallback;
  } catch {
    return fallback; // a damaged or missing file just means "start fresh"
  }
}

async function writeJson(name: string, value: unknown) {
  await invoke("write_store", { name, text: JSON.stringify(value, null, 2) });
}

// ---- profile
export const loadProfile = () => readJson<Profile>("profile", DEFAULT_PROFILE);
export const saveProfile = (p: Profile) => writeJson("profile", p);

// ---- feedback ("More like this" / "Not for me")
export const loadFeedback = () => readJson<Feedback>("feedback", EMPTY_FEEDBACK);
export const saveFeedback = (f: Feedback) => writeJson("feedback", f);

// ---- the evenings
// The file is a plain object keyed by date, so it is read without merging defaults.
async function loadLog(): Promise<DayLog> {
  try {
    const text = await invoke<string>("read_store", { name: "day" });
    return text ? (JSON.parse(text) as DayLog) : {};
  } catch {
    return {};
  }
}

export async function loadDay(key: string): Promise<DayRecord> {
  const log = await loadLog();
  return { ...EMPTY_DAY, ...log[key] };
}

export async function saveDay(key: string, patch: Partial<DayRecord>): Promise<DayRecord> {
  const log = await loadLog();
  const merged = { ...EMPTY_DAY, ...log[key], ...patch };
  log[key] = merged;
  const keys = Object.keys(log).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete log[old];
  await writeJson("day", log);
  return merged;
}

// ---- the vase: where each day's stems were placed (kept for 30 days, on this computer only)
// One entry per date. Each placed stem is saved by its id ("12" for a meeting's note, "season" for the season's own stem).
export type VaseLog = Record<string, Record<string, Placed>>;
const KEEP_VASE_DAYS = 30;

// Every saved day at once (the herbarium shows many pages).
export async function loadVaseLog(): Promise<VaseLog> {
  try {
    const text = await invoke<string>("read_store", { name: "vase" });
    return text ? (JSON.parse(text) as VaseLog) : {};
  } catch {
    return {};
  }
}

export async function loadVase(key: string): Promise<Record<string, Placed>> {
  try {
    const text = await invoke<string>("read_store", { name: "vase" });
    const log = text ? (JSON.parse(text) as VaseLog) : {};
    return log[key] ?? {};
  } catch {
    return {};
  }
}

export async function saveVase(key: string, placed: Record<string, Placed>): Promise<void> {
  let log: VaseLog = {};
  try {
    const text = await invoke<string>("read_store", { name: "vase" });
    if (text) log = JSON.parse(text) as VaseLog;
  } catch {
    log = {};
  }
  log[key] = placed;
  const keys = Object.keys(log).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_VASE_DAYS))) delete log[old];
  await writeJson("vase", log);
}

// ---- the people and places you work with, and your home currency (see zones.ts and money.ts)
export interface World {
  people: Person[]; // up to 5
  currency: string; // your home currency, "" until chosen (then a guess from the computer's region is used)
}
export const EMPTY_WORLD: World = { people: [], currency: "" };
export const loadWorld = () => readJson<World>("world", EMPTY_WORLD);
export const saveWorld = (w: World) => writeJson("world", w);

// ---- the last exchange rates that were fetched, so they still work with no internet
export async function loadRates(): Promise<Rates | null> {
  try {
    const text = await invoke<string>("read_store", { name: "rates" });
    return text ? (JSON.parse(text) as Rates) : null;
  } catch {
    return null;
  }
}
export const saveRates = (r: Rates) => writeJson("rates", r);
