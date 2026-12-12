// pimpernel.ts: the scarlet pimpernel (Anagallis arvensis), Linnaeus's 9 o'clock flower.
// A small plant with a flat, scarlet five-petal flower. Closed, it is a tiny red bud.

import { type Chart, FRAME_COUNT, drawSoil, emptyChart, fillPetal, put, wrapAngle } from "./pixel";

const CENTER_X = 16; // the line between columns 15 and 16
const FLOWER_Y = 12; // the middle of the flower head
const PETAL_COUNT = 5;

export function buildFrame(open: number): Chart {
  const chart = emptyChart();
  drawSoil(chart);

  // two small grass tufts on the soil
  put(chart, 6, 25, "G");
  put(chart, 7, 24, "G");
  put(chart, 25, 25, "G");
  put(chart, 24, 24, "G");

  // the stem, two squares wide, from the soil up to the flower
  for (let y = FLOWER_Y; y <= 25; y++) {
    put(chart, 15, y, "G");
    put(chart, 16, y, "G");
  }

  // two pairs of small oval leaves, with room to see the stem between them
  const leafPairs = [
    { y: 24, angle: 76, length: 6, width: 1.3 },
    { y: 19, angle: 54, length: 5.5, width: 1.3 },
  ];
  for (const leaf of leafPairs) {
    for (const side of [-1, 1]) {
      fillPetal(chart, { x: CENTER_X, y: leaf.y, angle: side * leaf.angle, length: leaf.length, width: leaf.width, rim: "G", body: "G" });
    }
  }

  // the five petals: all pointing up when it is a bud, then spreading into a flat star
  for (let i = 0; i < PETAL_COUNT; i++) {
    const around = wrapAngle((i * 360) / PETAL_COUNT);
    fillPetal(chart, {
      x: CENTER_X,
      y: FLOWER_Y,
      angle: around * open,
      length: 4 + 3.5 * open,
      width: 1.1 + 1.5 * open,
      rim: "D", // deep pink edge
      body: "R", // deep red inside
    });
  }

  // a cream centre, once the flower is open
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
