// hawksbeard.ts: the pink hawksbeard (Crepis rubra), Linnaeus's 6:30 flower.
// A dandelion-like head of many pink petals on a bare stem, with a rosette of long leaves.
// Closed, it is a tight pink-tipped bud held by green scales.

import { type Chart, FRAME_COUNT, drawSoil, emptyChart, fillPetal, put, wrapAngle } from "./pixel";

const CENTER_X = 16;
const FLOWER_Y = 12;
const PETAL_COUNT = 12;

export function buildFrame(open: number): Chart {
  const chart = emptyChart();
  drawSoil(chart);

  // a bare stem
  for (let y = FLOWER_Y; y <= 25; y++) {
    put(chart, 15, y, "G");
    put(chart, 16, y, "G");
  }

  // a low rosette of long, narrow leaves
  const leaves = [
    { angle: -78, length: 11, width: 1.5 },
    { angle: 78, length: 11, width: 1.5 },
    { angle: -52, length: 9, width: 1.5 },
    { angle: 52, length: 9, width: 1.5 },
  ];
  for (const leaf of leaves) {
    fillPetal(chart, { x: CENTER_X, y: 26, angle: leaf.angle, length: leaf.length, width: leaf.width, rim: "G", body: "G" });
  }

  // the green scales under the head (they hold the bud closed)
  for (const side of [-1, 1]) {
    fillPetal(chart, { x: CENTER_X, y: FLOWER_Y + 2, angle: side * (18 + 40 * open), length: 4.5, width: 1.1, rim: "G", body: "G" });
  }

  // the pink petals: pointing up in the bud, then spreading into a flat head
  for (let i = 0; i < PETAL_COUNT; i++) {
    const around = wrapAngle((i * 360) / PETAL_COUNT);
    const lag = Math.abs(around) > 90 ? Math.pow(open, 2) : open;
    fillPetal(chart, {
      x: CENTER_X,
      y: FLOWER_Y,
      angle: around * lag,
      length: 4.5 + 5 * open,
      width: 1.0 + 0.5 * open,
      rim: "D", // deep pink edge
      body: "S", // sakura pink inside
    });
  }

  // a small cream heart, once the flower is open
  if (open >= 0.5) {
    for (const [x, y] of [[15, FLOWER_Y - 1], [16, FLOWER_Y - 1], [15, FLOWER_Y], [16, FLOWER_Y]]) {
      put(chart, x, y, "C");
    }
  }
  return chart;
}

export const FRAMES: Chart[] = Array.from({ length: FRAME_COUNT }, (_, i) =>
  buildFrame(i / (FRAME_COUNT - 1))
);
