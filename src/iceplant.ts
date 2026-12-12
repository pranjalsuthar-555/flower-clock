// iceplant.ts: the ice plant (Mesembryanthemum crystallinum), Linnaeus's 10 o'clock flower.
// Fleshy green leaves that glitter like ice, and a daisy of many thin pink petals.
// Closed, the petals stand together in a spiky bud.

import { type Chart, FRAME_COUNT, drawSoil, emptyChart, fillPetal, put, wrapAngle } from "./pixel";

const CENTER_X = 16; // the line between columns 15 and 16
const FLOWER_Y = 12; // the middle of the flower head
const PETAL_COUNT = 14;

export function buildFrame(open: number): Chart {
  const chart = emptyChart();
  drawSoil(chart);

  // a short stem
  for (let y = FLOWER_Y; y <= 25; y++) {
    put(chart, 15, y, "G");
    put(chart, 16, y, "G");
  }

  // a rosette of fleshy leaves around the foot of the plant
  const leaves = [
    { angle: -80, length: 11, width: 2.2 },
    { angle: 80, length: 11, width: 2.2 },
    { angle: -62, length: 9.5, width: 2.2 },
    { angle: 62, length: 9.5, width: 2.2 },
    { angle: -42, length: 7.5, width: 2.0 },
    { angle: 42, length: 7.5, width: 2.0 },
  ];
  for (const leaf of leaves) {
    fillPetal(chart, { x: CENTER_X, y: 26, angle: leaf.angle, length: leaf.length, width: leaf.width, rim: "G", body: "G" });
  }
  // the "ice": little sky blue glitter dots on the leaves
  for (let y = 18; y < 27; y++) {
    for (let x = 0; x < 32; x++) {
      if (chart[y][x] === "G" && (x * 5 + y * 3) % 7 === 0) chart[y][x] = "B";
    }
  }

  // the thin petals: all pointing up when it is a bud, then spreading all around
  for (let i = 0; i < PETAL_COUNT; i++) {
    const around = wrapAngle((i * 360) / PETAL_COUNT);
    // the petals at the bottom open last, so the flower opens like a cup first
    const lag = Math.abs(around) > 90 ? Math.pow(open, 2.2) : open;
    fillPetal(chart, {
      x: CENTER_X,
      y: FLOWER_Y,
      angle: around * lag,
      length: 5 + 5 * open,
      width: 0.8,
      rim: "S", // sakura pink
      body: "P", // pale sakura pink
    });
  }

  // a cream centre with a deep pink heart, once the flower is open
  if (open >= 0.5) {
    const disc = [".CC.", "CDDC", "CDDC", ".CC."];
    disc.forEach((row, j) => {
      [...row].forEach((c, i) => {
        if (c !== ".") put(chart, CENTER_X - 2 + i, FLOWER_Y - 2 + j, c);
      });
    });
  }
  return chart;
}

export const FRAMES: Chart[] = Array.from({ length: FRAME_COUNT }, (_, i) =>
  buildFrame(i / (FRAME_COUNT - 1))
);
