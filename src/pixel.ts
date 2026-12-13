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
// The 7 colours of Kenzan, and nothing else (the same names are in src/colours.css).
export const COLOUR = {
  cobalt: "#2b59c3",
  white: "#ffffff",
  cream: "#f6f1e7",
  sakura: "#f4b6c8",
  hot: "#e8559a",
  navy: "#1b2140", // text and outlines
  leaf: "#4f8b4c", // leaves and stems only
} as const;

// Each letter of a chart is one of the 7 colours. (The old drawings used more shades: pale pink and cream are
// both cream now, deep pink and orange are both hot pink, and deep red, brown and navy are all navy. The flowers
// get their own redrawn pictures one by one, and then these old letters go away.)
// There is only a light set: the dark-mode set is gone.
export type Theme = "light";

export const PALETTES: Record<Theme, Record<string, string>> = {
  light: {
    P: COLOUR.cream, //   petal rim
    S: COLOUR.sakura, //  sakura pink
    D: COLOUR.hot, //     hot pink
    R: COLOUR.navy, //    flower centres
    N: COLOUR.navy, //    outlines, the water line
    B: COLOUR.cobalt, //  water
    W: COLOUR.white, //   white
    C: COLOUR.cream, //   cream
    T: COLOUR.navy, //    earth and branches
    G: COLOUR.leaf, //    leaves
    O: COLOUR.hot, //     poppy and day lily
  },
};

// ---------------------------------------------------------------- dots
// Light and feeling are never new colours: they are square dots of one palette colour over another, in the Bayer
// 4 by 4 pattern. A "dotted colour" is written "base|dot|level": the dot colour shows on `level` of every 16
// squares, the base colour on the rest.
export const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export const dotted = (base: string, dot: string, level: number) => `${base}|${dot}|${Math.round(Math.max(0, Math.min(16, level)))}`;

// The real colour of square (x, y) for a plain or dotted colour.
export function resolveColour(spec: string, x: number, y: number): string {
  if (!spec.includes("|")) return spec;
  const [base, dot, level] = spec.split("|");
  return BAYER4[((y % 4) + 4) % 4][((x % 4) + 4) % 4] < Number(level) ? dot : base;
}

// A dotted colour, as one flat colour (the dot colour), for tiny swatches in the text.
export const dotColour = (spec: string) => (spec.includes("|") ? spec.split("|")[1] : spec);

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
