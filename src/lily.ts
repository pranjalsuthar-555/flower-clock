// lily.ts: the white water lily (Nymphaea alba), the hero flower.
// It is drawn from a few petal shapes, so we can build several "frames"
// of it, from a closed bud (frame 0) to fully open (the last frame).

import { type Chart, FRAME_COUNT, emptyChart, fillPetal, put } from "./pixel";

// Where the flower sits: the middle of the grid, standing on the lily pad.
const CENTER_X = 16; // the line between columns 15 and 16
const BASE_Y = 25; // petals grow up from this row

// ---------------------------------------------------------------- the water
// Lily pad, navy water line, a few sky blue ripples and a brown stem.
function drawWater(chart: Chart) {
  // pad: two flat rows of green, with a small notch cut out on the right
  for (let x = 6; x <= 25; x++) put(chart, x, 26, "G");
  for (let x = 3; x <= 28; x++) put(chart, x, 27, "G");
  put(chart, 23, 26, ".");
  put(chart, 24, 27, ".");
  put(chart, 23, 27, ".");
  // navy water line right under the flower
  for (let x = 1; x <= 30; x++) put(chart, x, 28, "N");
  // sky blue ripples under the line
  for (let x = 4; x <= 10; x++) put(chart, x, 29, "B");
  for (let x = 21; x <= 27; x++) put(chart, x, 29, "B");
  for (let x = 8; x <= 12; x++) put(chart, x, 30, "B");
  for (let x = 19; x <= 23; x++) put(chart, x, 30, "B");
  // brown stem going down into the water
  for (let y = 29; y <= 31; y++) {
    put(chart, 15, y, "T");
    put(chart, 16, y, "T");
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

// Cream stamens in the middle of an open flower, with a deep pink heart.
function drawStamens(chart: Chart, open: number) {
  if (open < 0.5) return;
  const top = BASE_Y - 7;
  const rows = ["CCCC", "CDRC", "CCCC"];
  rows.forEach((row, i) => {
    [...row].forEach((c, j) => put(chart, CENTER_X - 2 + j, top + i, c));
  });
}

// Build one frame. open = 0 (shut bud) ... 1 (fully open).
export function buildFrame(open: number): Chart {
  const chart = emptyChart();
  drawWater(chart);
  for (const p of PETALS) {
    fillPetal(chart, {
      x: CENTER_X,
      y: BASE_Y,
      angle: p.closedAngle + (p.openAngle - p.closedAngle) * open,
      // a closed bud is a little shorter and slimmer than the open flower
      length: p.length * (0.85 + 0.15 * open),
      width: p.width * (0.7 + 0.3 * open),
      rim: "P", // pale pink rim
      body: "W", // white inside
      base: "S", // a blush of sakura near the base
      baseUntil: 0.16,
    });
  }
  drawStamens(chart, open);
  return chart;
}

// All frames, built once when the app starts.
export const FRAMES: Chart[] = Array.from({ length: FRAME_COUNT }, (_, i) =>
  buildFrame(i / (FRAME_COUNT - 1))
);
