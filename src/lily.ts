// lily.ts: the white water lily (Nymphaea alba) as a 32 x 32 cross-stitch chart.
//
// Every square holds one letter from the palette below ("." means empty).
// The lily is drawn from a few petal shapes, so we can build several "frames"
// of it, from a closed bud (frame 0) to fully open (the last frame).
// Everything is whole squares: no blur, no gradients, no soft shadows.

export const GRID = 32;

// The 10 colours of the chart, in two sets: one for light desktops, one for dark.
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
  },
  // Night garden: petals stay soft, and only the small details glow in neon.
  dark: {
    P: "#ffc4e1", // petal rim, soft neon sakura
    S: "#ff8fc2", // blush at the petal base
    D: "#ff4fa6", // hot pink
    R: "#ff1f8e", // neon magenta heart of the flower
    N: "#2fe3ff", // electric cyan water line
    B: "#2a8fd6", // ripples, a deeper cyan-blue
    W: "#fff8fc", // moon white
    C: "#fff09a", // glowing yellow stamens
    T: "#c98b5a", // lighter branch brown, so the stem shows on dark
    G: "#2fbf72", // bright night green
  },
};

// The faint cross-stitch line between squares, one colour per theme.
export const GRID_LINE: Record<Theme, string> = {
  light: "rgba(31, 47, 92, 0.22)",
  dark: "rgba(6, 8, 24, 0.45)",
};

export const FRAME_COUNT = 6; // frame 0 = closed bud, frame 5 = fully open

// Where the flower sits: the middle of the grid, standing on the lily pad.
const CENTER_X = 16; // the line between columns 15 and 16
const BASE_Y = 25; // petals grow up from this row

type Chart = string[][]; // chart[row][column] = one letter

function emptyChart(): Chart {
  return Array.from({ length: GRID }, () => Array<string>(GRID).fill("."));
}

// ---------------------------------------------------------------- the water
// Lily pad, navy water line, a few sky blue ripples and a brown stem.
function drawWater(chart: Chart) {
  const put = (x: number, y: number, c: string) => {
    if (x >= 0 && x < GRID && y >= 0 && y < GRID) chart[y][x] = c;
  };
  // pad: two flat rows of green, with a small notch cut out on the right
  for (let x = 6; x <= 25; x++) put(x, 26, "G");
  for (let x = 3; x <= 28; x++) put(x, 27, "G");
  put(23, 26, ".");
  put(24, 27, ".");
  put(23, 27, ".");
  // navy water line right under the flower
  for (let x = 1; x <= 30; x++) put(x, 28, "N");
  // sky blue ripples under the line
  for (let x = 4; x <= 10; x++) put(x, 29, "B");
  for (let x = 21; x <= 27; x++) put(x, 29, "B");
  for (let x = 8; x <= 12; x++) put(x, 30, "B");
  for (let x = 19; x <= 23; x++) put(x, 30, "B");
  // brown stem going down into the water
  for (let y = 29; y <= 31; y++) {
    put(15, y, "T");
    put(16, y, "T");
  }
}

// ---------------------------------------------------------------- the petals
interface Petal {
  closedAngle: number; // degrees from straight up when the bud is shut
  openAngle: number; //   degrees from straight up when fully open
  length: number; //      in squares
  width: number; //       widest half-width in squares
}

// Drawn from the back of the flower to the front. Negative = left, positive = right.
const PETALS: Petal[] = [
  // back row
  { closedAngle: -3, openAngle: -30, length: 17, width: 2.8 },
  { closedAngle: 3, openAngle: 30, length: 17, width: 2.8 },
  { closedAngle: 0, openAngle: 0, length: 18, width: 3.0 },
  // middle row
  { closedAngle: -6, openAngle: -60, length: 16, width: 3.0 },
  { closedAngle: 6, openAngle: 60, length: 16, width: 3.0 },
  // front row: these end up lying almost flat on the water
  { closedAngle: -9, openAngle: -84, length: 15, width: 3.0 },
  { closedAngle: 9, openAngle: 84, length: 15, width: 3.0 },
];

// Fill one petal into the chart. A petal is a leaf-shaped blob along a line.
function drawPetal(chart: Chart, p: Petal, open: number) {
  const angle = ((p.closedAngle + (p.openAngle - p.closedAngle) * open) * Math.PI) / 180;
  const dirX = Math.sin(angle);
  const dirY = -Math.cos(angle);
  // a closed bud is a little shorter than the open flower
  const length = p.length * (0.85 + 0.15 * open);
  // and slimmer, so the bud is a neat point
  const width = p.width * (0.7 + 0.3 * open);

  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const dx = x + 0.5 - CENTER_X;
      const dy = y + 0.5 - BASE_Y;
      const along = (dx * dirX + dy * dirY) / length; // 0 at the base, 1 at the tip
      if (along < 0 || along > 1) continue;
      const across = Math.abs(dx * dirY - dy * dirX); // distance from the petal's middle line
      const halfWidth = width * Math.sin(Math.PI * Math.pow(along, 0.7));
      if (across > halfWidth) continue;

      // colour: pale pink rim, white inside, a blush of sakura near the base
      let colour = "W";
      if (across > halfWidth - 0.9) colour = "P";
      else if (along < 0.16) colour = "S";
      chart[y][x] = colour;
    }
  }
}

// Cream stamens in the middle of an open flower, with a deep pink heart.
function drawStamens(chart: Chart, open: number) {
  if (open < 0.5) return;
  const top = BASE_Y - 7;
  const rows = ["CCCC", "CDRC", "CCCC"];
  rows.forEach((row, i) => {
    [...row].forEach((c, j) => {
      chart[top + i][CENTER_X - 2 + j] = c;
    });
  });
}

// Build one frame. open = 0 (shut bud) ... 1 (fully open).
export function buildFrame(open: number): Chart {
  const chart = emptyChart();
  drawWater(chart);
  PETALS.forEach((p) => drawPetal(chart, p, open));
  drawStamens(chart, open);
  return chart;
}

// All frames, built once when the app starts.
export const FRAMES: Chart[] = Array.from({ length: FRAME_COUNT }, (_, i) =>
  buildFrame(i / (FRAME_COUNT - 1))
);
