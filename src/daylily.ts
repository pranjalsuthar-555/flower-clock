// daylily.ts: the orange day lily (Hemerocallis fulva), Linnaeus's 8pm flower.
// A six-pointed orange star with a yellow throat, on a bare stem, with long arching leaves.
// Its flower lasts a single day, which is why it is the last flower of ours. Closed, it is
// a slim orange spike.

import { type Chart, FRAME_COUNT, drawSoil, emptyChart, fillPetal, put, wrapAngle } from "./pixel";

const CENTER_X = 16;
const FLOWER_Y = 12;
const PETAL_COUNT = 6;

export function buildFrame(open: number): Chart {
  const chart = emptyChart();
  drawSoil(chart);

  // the stem
  for (let y = FLOWER_Y; y <= 25; y++) {
    put(chart, 15, y, "G");
    put(chart, 16, y, "G");
  }

  // long arching strap leaves
  const leaves = [
    { angle: -70, length: 13, width: 1.3 },
    { angle: 70, length: 13, width: 1.3 },
    { angle: -42, length: 12, width: 1.2 },
    { angle: 42, length: 12, width: 1.2 },
  ];
  for (const leaf of leaves) {
    fillPetal(chart, { x: CENTER_X, y: 26, angle: leaf.angle, length: leaf.length, width: leaf.width, rim: "G", body: "G" });
  }

  // six petals: held together like a spike, then opening into a star
  for (let i = 0; i < PETAL_COUNT; i++) {
    const around = wrapAngle((i * 360) / PETAL_COUNT + 30);
    const lag = Math.abs(around) > 90 ? Math.pow(open, 2) : open;
    fillPetal(chart, {
      x: CENTER_X,
      y: FLOWER_Y,
      angle: around * lag,
      length: 5.5 + 3.5 * open,
      width: 1.1 + 1.3 * open,
      rim: "O",
      body: "O",
      base: "C", // yellow throat
      baseUntil: 0.3,
    });
  }

  // little dark stamens in the throat, once open
  if (open >= 0.6) {
    for (const [x, y] of [[14, FLOWER_Y - 1], [17, FLOWER_Y - 1], [15, FLOWER_Y + 1], [16, FLOWER_Y + 1]]) {
      put(chart, x, y, "T");
    }
  }
  return chart;
}

export const FRAMES: Chart[] = Array.from({ length: FRAME_COUNT }, (_, i) =>
  buildFrame(i / (FRAME_COUNT - 1))
);
