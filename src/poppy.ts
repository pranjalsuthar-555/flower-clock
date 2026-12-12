// poppy.ts: the Iceland poppy (Papaver nudicaule), Linnaeus's 7pm flower.
// Closed, it is a green bud that nods on a hooked stem. Open, it is a bright orange bowl
// of four crinkled petals facing the sky.

import { type Chart, FRAME_COUNT, drawSoil, emptyChart, fillPetal, put } from "./pixel";

export function buildFrame(open: number): Chart {
  const chart = emptyChart();
  drawSoil(chart);

  const nod = 1 - open; // 1 = bud hanging down, 0 = head facing up
  // where the flower head hangs from: the top of the stem when open, a hook to the right when closed
  const px = Math.round(16 + 4 * nod);
  const py = Math.round(13 - 3 * nod);

  // the stem, up to the top of the hook
  for (let y = py; y <= 25; y++) {
    put(chart, 15, y, "G");
    put(chart, 16, y, "G");
  }
  // the hook that carries a nodding bud sideways
  for (let x = 16; x <= px; x++) put(chart, x, py, "G");

  // two jagged leaves low on the stem
  for (const side of [-1, 1]) {
    fillPetal(chart, { x: 16, y: 25, angle: side * 62, length: 8, width: 1.6, rim: "G", body: "G" });
    fillPetal(chart, { x: 16, y: 20, angle: side * 44, length: 5.5, width: 1.2, rim: "G", body: "G" });
  }

  // four petals: folded in a bud (green, hanging down), then lifting into an open bowl
  const spread = [-48, -16, 16, 48];
  const bud = open < 0.3;
  for (const s of spread) {
    fillPetal(chart, {
      x: px,
      y: py,
      angle: 180 * nod + s * open,
      length: 6 + 2.5 * open,
      width: 2.6 + 0.8 * open,
      rim: bud ? "G" : "O",
      body: bud ? "G" : "O",
      base: bud ? undefined : "C", // a yellow base to each petal
      baseUntil: 0.3,
    });
  }

  // the green seed head and yellow stamens in the middle of the open bowl
  if (open >= 0.6) {
    for (const [x, y] of [[15, py - 1], [16, py - 1], [15, py], [16, py]]) put(chart, x, y, "G");
    for (const [x, y] of [[14, py - 2], [17, py - 2], [13, py], [18, py]]) put(chart, x, y, "C");
  }
  return chart;
}

export const FRAMES: Chart[] = Array.from({ length: FRAME_COUNT }, (_, i) =>
  buildFrame(i / (FRAME_COUNT - 1))
);
