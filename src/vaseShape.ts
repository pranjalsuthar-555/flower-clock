// vaseShape.ts: the shape of the vase window, in squares. Plain functions, easy to test.
//
// The picture is a grid of 72 x 64 squares (each 6 screen pixels wide):
//   rows 0 to 41   the room: a wall with a window
//   rows 36 to 41  the shallow bowl, with the kenzan (the pin holder) in it
//   rows 42 to 44  the table
//   rows 45 to 63  the tray, where today's stems wait
//
// A stem has two ends. Its foot is pushed onto one of the 8 pins of the kenzan, and its head is
// wherever you let go. Drag a head anywhere; nothing is ever wrong.

export const VASE_W = 72;
export const VASE_H = 64;
export const VASE_CELL_CSS_PX = 6;

export const PIN_Y = 34; //                           the row the stems stand on
export const PIN_XS = [29, 31, 33, 35, 37, 39, 41, 43]; // 8 pins on the kenzan
export const CENTRE_X = 36; //                         the middle of the bowl

export const HEAD = 9; //                             a head is 9 squares wide
export const TRAY_TOP = 46; //                        letting go at or below this row sends a stem back to the tray
export const HEAD_MIN_Y = 4;
export const HEAD_MAX_Y = 28; //                      a head always stands clear above the kenzan
export const HEAD_MIN_X = 5;
export const HEAD_MAX_X = VASE_W - 6;

// ------------------------------------------------------------ the tray
export const TRAY_SLOTS = 8;
export const TRAY_Y = 54; // the middle row of a waiting head

// Where the head of the k-th waiting stem rests (its middle square).
export function traySlot(k: number): { x: number; y: number } {
  return { x: 4 + 9 * k, y: TRAY_Y };
}

// ------------------------------------------------------------ the three lines of ikebana
// shin (heaven) is the tallest, soe (human) is a middle one leaning out, hikae (earth) is a short one in front.
// Each is shown as a faint pixel guide; a head near a guide fills it in softly. There is no score and no wrong place.
export interface Guide {
  id: "shin" | "soe" | "hikae";
  name: string; //   what it is called
  means: string; //  what it stands for
  x: number; //      where its head belongs (middle square)
  y: number;
}

export const GUIDES: Guide[] = [
  { id: "shin", name: "shin", means: "heaven, the tallest", x: 32, y: 8 },
  { id: "soe", name: "soe", means: "human, leaning out", x: 51, y: 20 },
  { id: "hikae", name: "hikae", means: "earth, short and in front", x: 23, y: 26 },
];

export const GUIDE_REACH = 4; // a head within 4 squares of a guide fills it in

export function guidesFilled(heads: { x: number; y: number }[]): Record<Guide["id"], boolean> {
  const filled = { shin: false, soe: false, hikae: false };
  for (const g of GUIDES) {
    filled[g.id] = heads.some((h) => Math.hypot(h.x - g.x, h.y - g.y) <= GUIDE_REACH);
  }
  return filled;
}

// ------------------------------------------------------------ placing a stem
export interface Placed {
  hx: number; // where the head is (middle square)
  hy: number;
  pin: number; // which pin the foot is on (0 to 7)
}

export function clampHead(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.min(HEAD_MAX_X, Math.max(HEAD_MIN_X, Math.round(x))),
    y: Math.min(HEAD_MAX_Y, Math.max(HEAD_MIN_Y, Math.round(y))),
  };
}

// The foot goes to the pin nearest to where a stem standing a little upright would want it:
// a head far to the left or right is fed from a pin nearer the middle, so stems lean outward from the kenzan.
// A pin already taken by another stem is skipped (unless all 8 are taken).
export function pinFor(headX: number, taken: number[]): number {
  const wanted = CENTRE_X + (headX - CENTRE_X) * 0.25;
  const order = PIN_XS.map((x, i) => ({ i, d: Math.abs(x - wanted) })).sort((a, b) => a.d - b.d || a.i - b.i);
  return (order.find((o) => !taken.includes(o.i)) ?? order[0]).i;
}

export function plant(headX: number, headY: number, taken: number[]): Placed {
  const head = clampHead(headX, headY);
  return { hx: head.x, hy: head.y, pin: pinFor(head.x, taken) };
}

// A line of squares from one square to another (Bresenham), for the stem.
export function line(x0: number, y0: number, x1: number, y1: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (;;) {
    out.push({ x, y });
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
  return out;
}

// ------------------------------------------------------------ breathing
// While you arrange, a soft light around the bowl breathes: 4 seconds in, 6 seconds out.
// It moves in steps (a stepped ring, never a smooth glow): 1 to 4 on the way in, 4 down to 1 on the way out.
export const BREATH_IN_MS = 4000;
export const BREATH_OUT_MS = 6000;

export interface Breath {
  phase: "in" | "out";
  level: number; // 1 to 4
}

export function breathAt(ms: number): Breath {
  const t = ((ms % (BREATH_IN_MS + BREATH_OUT_MS)) + BREATH_IN_MS + BREATH_OUT_MS) % (BREATH_IN_MS + BREATH_OUT_MS);
  if (t < BREATH_IN_MS) return { phase: "in", level: 1 + Math.floor(t / 1000) };
  return { phase: "out", level: 4 - Math.floor((t - BREATH_IN_MS) / 1500) };
}

// How far the light reaches (in squares) at each level.
export const LIGHT_REACH = [0, 12, 18, 24, 30];

// The room slows down: things drift one step every 2 seconds.
export const DRIFT_MS = 2000;
