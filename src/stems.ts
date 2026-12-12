// stems.ts: what a stem is, and how the vase decides what each one looks like.
// Plain functions, no drawing, so they are easy to test.
//
// A stem is one meeting of the day. It keeps:
//   - the flower of its hour (the one you watched grow as a bud)
//   - the petal colour of its feeling chip
//   - a second bloom, once you have had many meetings of that kind
// And every micro-season brings one extra stem of its own, so there is always something to arrange.

import { flowerForHour, type FlowerId } from "./flowers";
import { petalShades, type FeelingId } from "./feelings";
import type { Theme } from "./pixel";
import { SEASONS, type Season } from "./seasons";

// ------------------------------------------------------------ what the notes file sends
export interface StemRow {
  id: number;
  startedMs: number;
  endedMs: number;
  hour: number;
  feeling: string; // "" when no chip was chosen
}

export interface HourCount {
  hour: number;
  count: number;
}

// ------------------------------------------------------------ how a stem looks
// A head is 9 x 9 squares. r = the rim of the petals, b = their body, c = the centre. "." is empty.
export type Sprite = string[];

const FAMILIES: Sprite[] = [
  // 0 round
  ["..rrrrr..", ".rbbbbbr.", "rbbbbbbbr", "rbbbcbbbr", "rbbcccbbr", "rbbbcbbbr", "rbbbbbbbr", ".rbbbbbr.", "..rrrrr.."],
  // 1 cup (a tulip)
  ["r...r...r", "rr..r..rr", "rbr.b.rbr", "rbbrbrbbr", ".rbbbbbr.", ".rbbcbbr.", "..rbbbr..", "...rbr...", "....r...."],
  // 2 star
  ["....r....", "....r....", ".rr.b.rr.", "..rbbbr..", "rrbbcbbrr", "..rbbbr..", ".rr.b.rr.", "....r....", "....r...."],
  // 3 bell
  ["....r....", "...rbr...", "..rbbbr..", "..rbbbr..", ".rbbbbbr.", ".rbbbbbr.", "rbbbbbbbr", "rrrrrrrrr", "...rcr..."],
  // 4 spike (an iris or a lupin)
  ["....r....", "...rbr...", "....b....", "..r.b.r..", ".rbrbrbr.", "..r.b.r..", ".rbrbrbr.", "..r.c.r..", "....b...."],
  // 5 cluster
  [".rrr.rrr.", "rbbbrbbbr", "rbcbrbcbr", "rbbbrbbbr", ".rrrrrrr.", "..rbbbr..", "..rbcbr..", "..rbbbr..", "...rrr..."],
  // 6 cross (a camellia)
  ["...rrr...", "..rbbbr..", "..rbbbr..", "rrrbbbrrr", "rbbbcbbbr", "rrrbbbrrr", "..rbbbr..", "..rbbbr..", "...rrr..."],
  // 7 fan (a maple leaf)
  ["....r....", "..r.r.r..", "..rrbrr..", ".rbbbbbr.", "rrbbcbbrr", ".rbbbbbr.", "..rrbrr..", "....b....", "....b...."],
  // 8 bud (a peony)
  ["...rrr...", "..rbbbr..", ".rbbbbbr.", ".rbbcbbr.", ".rbbbbbr.", "..rbbbr..", ".rr.r.rr.", "r...r...r", "....r...."],
];

// The water lily of the plan: eight pointed petals around a cream heart.
const LILY: Sprite = ["....r....", ".r..b..r.", "..rbbbr..", ".rbbbbbr.", "rbbbcbbbr", ".rbbbbbr.", "..rbbbr..", ".r..b..r.", "....r...."];

// A small second bloom, for a stem that has earned one (5 x 5).
export const MINI: Sprite = ["..r..", ".rbr.", "rbcbr", ".rbr.", "..r.."];

// Rim, body and centre colours (palette letters). Seasons take the 8 colourways in turn.
type Colours = { r: string; b: string; c: string };
const COLOURWAYS: Colours[] = [
  { r: "S", b: "P", c: "C" }, // sakura
  { r: "D", b: "S", c: "C" }, // deep pink
  { r: "R", b: "D", c: "C" }, // deep red
  { r: "P", b: "W", c: "C" }, // white
  { r: "O", b: "C", c: "R" }, // warm orange
  { r: "B", b: "W", c: "N" }, // sky blue
  { r: "N", b: "B", c: "W" }, // navy and sky
  { r: "C", b: "P", c: "O" }, // cream
];

export interface Look {
  sprite: Sprite;
  colours: Colours;
}

// The three flowers a meeting can have (see flowers.ts), each with its own shape and colours.
const MEETING_LOOK: Partial<Record<FlowerId, Look>> = {
  lily: { sprite: LILY, colours: { r: "P", b: "W", c: "C" } }, //       white petals, cream heart
  pimpernel: { sprite: FAMILIES[2], colours: { r: "R", b: "D", c: "C" } }, // scarlet star
  iceplant: { sprite: FAMILIES[0], colours: { r: "S", b: "P", c: "C" } }, //  pink and white disc
};

export function meetingLook(hour: number): Look {
  return MEETING_LOOK[flowerForHour(hour)] ?? MEETING_LOOK.lily!;
}

// The stem of a micro-season. 9 shapes and 8 colourways, taken in turn: 9 and 8 share no factor,
// so all 72 micro-seasons get a different pair and none repeats within the year.
export function seasonLook(index: number): Look {
  return { sprite: FAMILIES[index % FAMILIES.length], colours: COLOURWAYS[index % COLOURWAYS.length] };
}

export function seasonIndex(season: Season): number {
  return SEASONS.indexOf(season);
}

// The colours a head is painted with. A feeling chip recolours the petals (rim deep, body middle),
// as it does for the flower in the note box; the centre keeps its own colour.
export function headColours(look: Look, feeling: FeelingId | null, theme: Theme): Colours {
  const shades = petalShades(feeling, theme);
  if (!shades) return look.colours;
  return { r: shades.D, b: shades.S, c: look.colours.c };
}

// ------------------------------------------------------------ the second bloom
export const OFTEN = 5; // after this many meetings of one kind, its stems grow a second bloom

// How many meetings of the same flower as this hour's there have ever been.
export function usesOfKind(hour: number, counts: HourCount[]): number {
  const kind = flowerForHour(hour);
  return counts.filter((c) => flowerForHour(c.hour) === kind).reduce((sum, c) => sum + c.count, 0);
}

export function bloomCount(uses: number): 1 | 2 {
  return uses >= OFTEN ? 2 : 1;
}

// ------------------------------------------------------------ the stems of a day, ready to arrange
export interface StemView {
  id: string; //            "12" for a meeting's note, "season" for the micro-season's own stem
  look: Look;
  feeling: FeelingId | null;
  blooms: 1 | 2;
}

export const SEASON_STEM_ID = "season";
export const MAX_MEETING_STEMS = 7; // the tray has room for 7 meetings and the season's stem; the newest 7 show

const FEELING_IDS: string[] = ["calm", "glad", "tired", "worried", "stuck", "fired up"];

export function stemsForDay(rows: StemRow[], counts: HourCount[], season: Season): StemView[] {
  const meetings = rows.slice(-MAX_MEETING_STEMS).map<StemView>((row) => ({
    id: String(row.id),
    look: meetingLook(row.hour),
    feeling: FEELING_IDS.includes(row.feeling) ? (row.feeling as FeelingId) : null,
    blooms: bloomCount(usesOfKind(row.hour, counts)),
  }));
  const own: StemView = { id: SEASON_STEM_ID, look: seasonLook(seasonIndex(season)), feeling: null, blooms: 1 };
  return [...meetings, own];
}

// ------------------------------------------------------------ "Arrange for a minute?"
export const IN_A_ROW_GAP_MS = 20 * 60 * 1000; // meetings less than 20 minutes apart are "in a row"
export const IN_A_ROW = 3;

// How many meetings in a row end with this one (back to back, gaps under 20 minutes).
export function meetingsInARow(rows: Pick<StemRow, "id" | "startedMs" | "endedMs">[], id: number): number {
  const sorted = [...rows].sort((a, b) => a.startedMs - b.startedMs);
  const at = sorted.findIndex((r) => r.id === id);
  if (at < 0) return 0;
  let count = 1;
  for (let i = at; i > 0; i--) {
    if (sorted[i].startedMs - sorted[i - 1].endedMs > IN_A_ROW_GAP_MS) break;
    count++;
  }
  return count;
}

// ------------------------------------------------------------ the season of the year, for the room
export type Quarter = "spring" | "summer" | "autumn" | "winter";

// The four big seasons follow the almanac's own headings (see seasons.ts):
// spring from 4 Feb, summer from 5 May, autumn from 7 Aug, winter from 7 Nov.
export function quarterOf(season: Season): Quarter {
  const at = season.month * 100 + season.day;
  if (at >= 204 && at < 505) return "spring";
  if (at >= 505 && at < 807) return "summer";
  if (at >= 807 && at < 1107) return "autumn";
  return "winter";
}

// ------------------------------------------------------------ the hour of the day, for the room
export type Period = "morning" | "noon" | "sunset" | "night";

// With a sunset time (worked out offline for the chosen city) the evening follows the real sun;
// without one, 5 to 7:30 pm counts as sunset.
export function periodAt(now: Date, sunset: Date | null): Period {
  const h = now.getHours() + now.getMinutes() / 60;
  if (sunset) {
    const s = sunset.getHours() + sunset.getMinutes() / 60;
    if (h >= s - 1 && h <= s + 0.75) return "sunset";
    if (h > s + 0.75 || h < 5) return "night";
  } else {
    if (h >= 17 && h < 19.5) return "sunset";
    if (h >= 19.5 || h < 5) return "night";
  }
  return h < 11 ? "morning" : "noon";
}
