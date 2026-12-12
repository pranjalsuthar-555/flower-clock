// vaseScene.ts: builds the picture of the vase as a grid of squares. No canvas here, so it can be
// tested, and looked at as a PNG in the tests. Vase.tsx paints the result.
//
// A square holds a palette letter ("P", "N", ... see pixel.ts), a "#rrggbb" colour (a feeling's petals),
// or "." for empty. The picture is in three layers, painted in this order:
//   back     the wall, the window, the drifting petals
//   overlay  the breathing light and the three ikebana guides (flat colour at a fixed see-through level)
//   front    the table, the tray, the bowl, the kenzan and the stems

import { headColours, MINI, type Period, type Quarter, type Sprite, type StemView } from "./stems";
import type { Theme } from "./pixel";
import {
  CENTRE_X,
  GUIDES,
  LIGHT_REACH,
  PIN_XS,
  PIN_Y,
  TRAY_TOP,
  VASE_H,
  VASE_W,
  clampHead,
  guidesFilled,
  line,
  pinFor,
  traySlot,
  type Placed,
} from "./vaseShape";

export interface OverlayCell {
  x: number;
  y: number;
  c: string;
  a: number;
}

export interface Scene {
  back: string[];
  overlay: OverlayCell[];
  front: string[];
}

export interface SceneInput {
  stems: StemView[];
  placed: Record<string, Placed>;
  held: { id: string; x: number; y: number } | null; // the stem in your hand (its head follows the mouse)
  theme: Theme;
  period: Period;
  quarter: Quarter;
  breath: number; // 0 to 4, how far the light reaches
  drift: number; //  counts up every 2 seconds; things drift one step
}

export const EMPTY = ".";

function blank(): string[] {
  return Array<string>(VASE_W * VASE_H).fill(EMPTY);
}

function put(layer: string[], x: number, y: number, c: string) {
  if (x >= 0 && x < VASE_W && y >= 0 && y < VASE_H) layer[y * VASE_W + x] = c;
}

function rect(layer: string[], x0: number, y0: number, x1: number, y1: number, c: string) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(layer, x, y, c);
}

const DARK_WALL = "#1b1e30";
const DARK_TRAY = "#141728";
const DARK_SKY = "#0e1020";

// ------------------------------------------------------------ the room
const WIN = { x0: 50, y0: 4, x1: 67, y1: 19 }; // the window frame

function drawRoom(back: string[], i: SceneInput) {
  const { period, theme, quarter } = i;
  const wall = theme === "dark" ? DARK_WALL : period === "night" ? "N" : period === "noon" ? "P" : "C";
  rect(back, 0, 0, VASE_W - 1, 41, wall);

  // the window: a brown frame, the sky of the hour, and a cross of bars
  rect(back, WIN.x0, WIN.y0, WIN.x1, WIN.y1, "T");
  const sx0 = WIN.x0 + 1;
  const sx1 = WIN.x1 - 1;
  const sy0 = WIN.y0 + 1;
  const sy1 = WIN.y1 - 1;
  if (period === "night") {
    rect(back, sx0, sy0, sx1, sy1, theme === "dark" ? DARK_SKY : "N");
    for (const [x, y] of [[53, 6], [57, 9], [62, 7], [65, 12], [55, 15], [60, 16]]) put(back, x, y, "W");
    rect(back, 63, 14, 64, 15, "C"); // the moon
    put(back, 64, 14, theme === "dark" ? DARK_SKY : "N");
  } else if (period === "sunset") {
    const third = Math.floor((sy1 - sy0 + 1) / 3);
    rect(back, sx0, sy0, sx1, sy0 + third - 1, "S");
    rect(back, sx0, sy0 + third, sx1, sy0 + 2 * third - 1, "O");
    rect(back, sx0, sy0 + 2 * third, sx1, sy1, "D");
    rect(back, 54, 14, 56, 16, "R"); // the low sun
  } else {
    rect(back, sx0, sy0, sx1, sy1, "B");
    if (period === "morning") rect(back, 52, 15, 54, 17, "O"); // a low sun, left
    else rect(back, 60, 6, 62, 8, "C"); //                        a high sun
  }
  // the bars of the window
  rect(back, 58, sy0, 59, sy1, "T");
  rect(back, sx0, 11, sx1, 12, "T");

  drawSeasonInWindow(back, quarter);
}

// What the micro-season's quarter of the year puts in the window.
function drawSeasonInWindow(back: string[], quarter: Quarter) {
  if (quarter === "spring") {
    // a branch with blossom
    for (const p of line(66, 5, 56, 10)) put(back, p.x, p.y, "T");
    for (const [x, y] of [[64, 6], [61, 7], [58, 9], [63, 8], [60, 9]]) put(back, x, y, "S");
    for (const [x, y] of [[64, 7], [61, 8]]) put(back, x, y, "P");
    put(back, 61, 7, "D");
  } else if (quarter === "summer") {
    // green leaves along the top of the window
    for (const [x, y] of [[52, 5], [53, 5], [53, 6], [56, 5], [57, 5], [57, 6], [61, 5], [62, 5], [62, 6], [65, 5], [66, 5], [66, 6]]) put(back, x, y, "G");
  } else if (quarter === "autumn") {
    // a few maple leaves, red and orange
    for (const [x, y, c] of [[53, 6, "R"], [54, 6, "R"], [54, 7, "O"], [62, 7, "O"], [63, 7, "O"], [63, 8, "R"], [56, 16, "R"], [64, 17, "O"]] as [number, number, string][]) put(back, x, y, c);
  } else {
    // a bare branch, and snow on the sill
    for (const p of line(66, 6, 55, 9)) put(back, p.x, p.y, "T");
    for (const p of line(61, 8, 63, 5)) put(back, p.x, p.y, "T");
    rect(back, 51, 18, 66, 18, "W");
  }
}

// A few petals, leaves, snowflakes or fireflies drift slowly across the wall, one step every 2 seconds.
function drawDrift(back: string[], i: SceneInput) {
  const night = i.period === "night";
  const colour =
    i.quarter === "spring" ? "S"
    : i.quarter === "autumn" ? "O"
    : i.quarter === "winter" ? (night || i.theme === "dark" ? "W" : "B")
    : night ? "C"
    : null; // in summer by day nothing falls
  if (!colour) return;
  const xs = [6, 14, 23, 31, 40, 46];
  const sway = [0, 1, 1, 0, -1, -1];
  xs.forEach((x0, n) => {
    const y = (n * 9 + i.drift) % 36;
    const x = x0 + sway[(i.drift + n) % sway.length];
    if (x >= WIN.x0 - 1 && y >= WIN.y0 - 1 && y <= WIN.y1 + 1) return; // never in front of the window
    put(back, x, y, colour);
  });
}

// ------------------------------------------------------------ the breathing light, and the guides
function drawLight(overlay: OverlayCell[], level: number, dim: boolean) {
  const reach = LIGHT_REACH[Math.max(0, Math.min(4, level))];
  if (reach === 0) return;
  for (let y = 0; y <= 41; y++) {
    for (let x = 0; x < VASE_W; x++) {
      const d = Math.hypot(x - CENTRE_X, (y - 30) * 1.15);
      if (d <= reach) overlay.push({ x, y, c: "W", a: (d <= reach * 0.55 ? 0.26 : 0.13) * (dim ? 0.55 : 1) });
    }
  }
}

function drawGuides(overlay: OverlayCell[], heads: { x: number; y: number }[]) {
  const filled = guidesFilled(heads);
  for (const g of GUIDES) {
    // a dotted line from the middle of the kenzan to where the head belongs
    line(CENTRE_X, PIN_Y, g.x, g.y).forEach((p, n) => {
      if (n % 2 === 0) overlay.push({ x: p.x, y: p.y, c: "D", a: 0.45 });
    });
    // the ring (filled in softly when a head is near)
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const edge = Math.max(Math.abs(dx), Math.abs(dy)) === 2 && Math.abs(dx) + Math.abs(dy) < 4;
        const inside = Math.abs(dx) + Math.abs(dy) <= 2;
        if (filled[g.id] ? inside || edge : edge) overlay.push({ x: g.x + dx, y: g.y + dy, c: filled[g.id] ? "S" : "D", a: filled[g.id] ? 0.6 : 0.5 });
      }
    }
  }
}

// ------------------------------------------------------------ the table, the tray, the bowl, the kenzan
function drawTableAndTray(front: string[], theme: Theme, period: Period) {
  const dim = theme === "dark" || period === "night"; // at night the tray is dim too, so it does not glare
  rect(front, 0, 42, VASE_W - 1, 43, "T");
  rect(front, 0, 44, VASE_W - 1, 44, dim ? DARK_SKY : "N");
  rect(front, 0, 45, VASE_W - 1, VASE_H - 1, dim ? DARK_TRAY : "C");
  rect(front, 0, 45, VASE_W - 1, 45, dim ? DARK_SKY : "N");
}

// A shallow bowl, with the kenzan: a flat plate of brown with 8 white pins standing in it.
function drawBowl(front: string[]) {
  const rows: [number, number, number, string][] = [
    [36, 24, 48, "W"], //  the rim
    [37, 24, 48, "B"],
    [38, 25, 47, "B"],
    [39, 26, 46, "B"],
    [40, 28, 44, "B"],
    [41, 31, 41, "N"], //  the foot
  ];
  for (const [y, x0, x1, c] of rows) rect(front, x0, y, x1, y, c);
  put(front, 24, 37, "N");
  put(front, 48, 37, "N");
  rect(front, 29, 35, 43, 35, "T"); // the kenzan plate
  for (const x of PIN_XS) put(front, x, PIN_Y, "W"); // the pins
}

// ------------------------------------------------------------ stems
function paintSprite(layer: string[], sprite: Sprite, cx: number, cy: number, colours: { r: string; b: string; c: string }) {
  const w = sprite.length;
  const ox = cx - Math.floor(w / 2);
  const oy = cy - Math.floor(w / 2);
  sprite.forEach((row, dy) => {
    [...row].forEach((ch, dx) => {
      if (ch === "r") put(layer, ox + dx, oy + dy, colours.r);
      else if (ch === "b") put(layer, ox + dx, oy + dy, colours.b);
      else if (ch === "c") put(layer, ox + dx, oy + dy, colours.c);
    });
  });
}

// One standing stem: the line, two leaves, the head, and a second small bloom for a stem that has earned one.
function drawStem(front: string[], s: StemView, foot: number, head: { x: number; y: number }, theme: Theme) {
  const colours = headColours(s.look, s.feeling, theme);
  const fx = PIN_XS[foot];
  const stem = line(fx, PIN_Y, head.x, head.y);
  for (const p of stem) put(front, p.x, p.y, "G");
  const at = (f: number) => stem[Math.min(stem.length - 1, Math.max(0, Math.round((stem.length - 1) * f)))];
  const side = head.x >= fx ? 1 : -1;
  const a = at(0.3);
  const b = at(0.55);
  put(front, a.x - side, a.y, "G");
  put(front, a.x - 2 * side, a.y - 1, "G");
  put(front, b.x + side, b.y, "G");
  put(front, b.x + 2 * side, b.y - 1, "G");
  if (s.blooms === 2) {
    const c = at(0.7);
    for (const p of line(c.x, c.y, c.x - side * 3, c.y - 2)) put(front, p.x, p.y, "G");
    paintSprite(front, MINI, c.x - side * 5, c.y - 3, colours);
  }
  paintSprite(front, s.look.sprite, head.x, head.y, colours);
}

// A stem waiting in the tray: the head rests on a short green stub.
function drawWaiting(front: string[], s: StemView, slot: number, theme: Theme) {
  const spot = traySlot(slot);
  const colours = headColours(s.look, s.feeling, theme);
  for (let y = spot.y + 5; y <= spot.y + 8; y++) put(front, spot.x, y, "G");
  put(front, spot.x - 1, spot.y + 7, "G");
  put(front, spot.x + 1, spot.y + 6, "G");
  paintSprite(front, s.look.sprite, spot.x, spot.y, colours);
  if (s.blooms === 2) paintSprite(front, MINI, spot.x + 5, spot.y + 5, colours);
}

// The arrangement on its own, pressed flat for the herbarium: the stems and heads, no room and no bowl.
export function buildPressed(stems: StemView[], placed: Record<string, Placed>, theme: Theme): string[] {
  const front = blank();
  for (const s of stems) {
    const p = placed[s.id];
    if (p) drawStem(front, s, p.pin, { x: p.hx, y: p.hy }, theme);
  }
  return front;
}

// ------------------------------------------------------------ the whole picture
export function buildScene(i: SceneInput): Scene {
  const back = blank();
  const overlay: OverlayCell[] = [];
  const front = blank();

  drawRoom(back, i);
  drawDrift(back, i);

  const heldId = i.held?.id ?? null;
  const planted = i.stems.filter((s) => i.placed[s.id] && s.id !== heldId);
  const heads = planted.map((s) => ({ x: i.placed[s.id].hx, y: i.placed[s.id].hy }));
  if (i.held && i.held.y < TRAY_TOP) heads.push(clampHead(i.held.x, i.held.y));

  drawLight(overlay, i.breath, i.theme === "dark" || i.period === "night");
  drawGuides(overlay, heads);

  drawTableAndTray(front, i.theme, i.period);
  drawBowl(front);

  i.stems.forEach((s, slot) => {
    if (s.id !== heldId && !i.placed[s.id]) drawWaiting(front, s, slot, i.theme);
  });
  for (const s of planted) {
    const p = i.placed[s.id];
    drawStem(front, s, p.pin, { x: p.hx, y: p.hy }, i.theme);
  }
  if (i.held) {
    const s = i.stems.find((x) => x.id === i.held!.id);
    if (s) {
      if (i.held.y < TRAY_TOP) {
        const taken = planted.map((o) => i.placed[o.id].pin);
        const head = clampHead(i.held.x, i.held.y);
        drawStem(front, s, pinFor(head.x, taken), head, i.theme);
      } else {
        // above the tray, just the head, so it is clear that letting go here puts it back
        const hx = Math.min(VASE_W - 5, Math.max(4, Math.round(i.held.x)));
        const hy = Math.min(VASE_H - 5, Math.round(i.held.y));
        paintSprite(front, s.look.sprite, hx, hy, headColours(s.look, s.feeling, i.theme));
      }
    }
  }
  return { back, overlay, front };
}

