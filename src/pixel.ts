// pixel.ts: the shared tools every flower is drawn with.
//
// A flower is a 32 x 32 cross-stitch chart. Every square holds one letter
// from the palette below ("." means empty). Everything is whole squares:
// no blur, no gradients, no soft shadows.

export const GRID = 32;
export const FRAME_COUNT = 6; // frame 0 = closed bud, last frame = fully open

// chart[row][column] = one letter
export type Chart = string[][];

// ---------------------------------------------------------------- colours
// The 11 colours of the chart, in two sets: one for light desktops, one for dark.
// Each letter keeps its job in both sets (P = petal rim, N = water line, ...),
// so the drawing never changes, only the colours do.
export type Theme = "light" | "dark";

export const PALETTES: Record<Theme, Record<string, string>> = {
  light: {
    P: "#fbe3ea", // pale sakura pink
    S: "#f4b0c4", // sakura pink
    D: "#dc6b93", // deep pink
    R: "#a52a48", // deep red
    N: "#1f2f5c", // navy
    B: "#a5d0ee", // soft sky blue
    W: "#ffffff", // white
    C: "#f8ecc6", // cream
    T: "#7b5538", // branch brown
    G: "#4f8b4c", // leaf green
    O: "#f08c3a", // warm orange (Iceland poppy, orange day lily)
  },
  // Night garden: petals stay soft, and only the small details glow in neon.
  dark: {
    P: "#ffc4e1", // petal rim, soft neon sakura
    S: "#ff8fc2", // blush at the petal base
    D: "#ff4fa6", // hot pink
    R: "#ff1f8e", // neon magenta
    N: "#2fe3ff", // electric cyan water line
    B: "#2a8fd6", // ripples, a deeper cyan-blue
    W: "#fff8fc", // moon white
    C: "#fff09a", // glowing yellow
    T: "#c98b5a", // lighter branch brown, so it shows on dark
    G: "#2fbf72", // bright night green
    O: "#ffa43a", // glowing amber orange
  },
};

// The faint cross-stitch line between squares, one colour per theme.
export const GRID_LINE: Record<Theme, string> = {
  light: "rgba(31, 47, 92, 0.22)",
  dark: "rgba(6, 8, 24, 0.45)",
};

// On the desktop flower the stitch lines are bolder, so each square reads as one stitch
// (like a cross-stitch chart seen up close): a dark gap on the right and bottom, and a
// pale edge on the top and left. The pressed card keeps the faint GRID_LINE above.
export const STITCH_LINE: Record<Theme, string> = {
  light: "rgba(31, 47, 92, 0.5)",
  dark: "rgba(6, 8, 24, 0.7)",
};
export const STITCH_EDGE = "rgba(255, 255, 255, 0.3)";

// ---------------------------------------------------------------- drawing
export function emptyChart(): Chart {
  return Array.from({ length: GRID }, () => Array<string>(GRID).fill("."));
}

// Put one square on the chart (ignores anything outside the grid).
export function put(chart: Chart, x: number, y: number, colour: string) {
  if (x >= 0 && x < GRID && y >= 0 && y < GRID) chart[y][x] = colour;
}

export interface PetalLook {
  x: number; //          where the petal starts (column)
  y: number; //          where the petal starts (row)
  angle: number; //      degrees from straight up; negative = left, positive = right
  length: number; //     in squares
  width: number; //      widest half-width in squares
  rim: string; //        colour of the outer edge
  body: string; //       colour of the inside
  base?: string; //      optional blush near the start of the petal
  baseUntil?: number; // how far along the petal that blush reaches (0 to 1)
}

// Fill one petal (or leaf) into the chart. It is a leaf-shaped blob along a line.
export function fillPetal(chart: Chart, p: PetalLook) {
  const angle = (p.angle * Math.PI) / 180;
  const dirX = Math.sin(angle);
  const dirY = -Math.cos(angle);

  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const dx = x + 0.5 - p.x;
      const dy = y + 0.5 - p.y;
      const along = (dx * dirX + dy * dirY) / p.length; // 0 at the start, 1 at the tip
      if (along < 0 || along > 1) continue;
      const across = Math.abs(dx * dirY - dy * dirX); // distance from the middle line
      const halfWidth = p.width * Math.sin(Math.PI * Math.pow(along, 0.7));
      if (across > halfWidth) continue;

      let colour = p.body;
      if (across > halfWidth - 0.9) colour = p.rim;
      else if (p.base && along < (p.baseUntil ?? 0)) colour = p.base;
      chart[y][x] = colour;
    }
  }
}

// Soil and a navy ground line, for flowers that grow on land (the lily floats on water instead).
export function drawSoil(chart: Chart) {
  for (let x = 8; x <= 23; x++) put(chart, x, 26, "T"); // a low mound of brown earth
  for (let x = 4; x <= 27; x++) put(chart, x, 27, "T");
  for (let x = 1; x <= 30; x++) put(chart, x, 28, "N"); // navy line under the flower
}

// Turn any angle into the range -180 to 180 degrees.
export function wrapAngle(degrees: number): number {
  return ((((degrees + 180) % 360) + 360) % 360) - 180;
}
