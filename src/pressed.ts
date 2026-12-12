// pressed.ts: drawing a pressed arrangement (stems and heads only, no room, no bowl) from a grid of squares.
// The grid comes from buildPressed in vaseScene.ts. Used by the herbarium window and by the share-safe picture.

import { glowPalette } from "./sun";
import { PALETTES, STITCH_EDGE, STITCH_LINE, type Theme } from "./pixel";
import { VASE_H, VASE_W } from "./vaseShape";

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

// The smallest box around everything drawn, with a margin of squares (null if nothing is drawn).
export function boxOf(layer: string[], margin = 1): Box | null {
  let box: Box | null = null;
  for (let y = 0; y < VASE_H; y++) {
    for (let x = 0; x < VASE_W; x++) {
      if (layer[y * VASE_W + x] === ".") continue;
      box = box
        ? { x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y) }
        : { x0: x, y0: y, x1: x, y1: y };
    }
  }
  if (!box) return null;
  return {
    x0: Math.max(0, box.x0 - margin),
    y0: Math.max(0, box.y0 - margin),
    x1: Math.min(VASE_W - 1, box.x1 + margin),
    y1: Math.min(VASE_H - 1, box.y1 + margin),
  };
}

export const boxWidth = (b: Box) => b.x1 - b.x0 + 1;
export const boxHeight = (b: Box) => b.y1 - b.y0 + 1;

// Draw the squares inside the box at (x, y), each `cell` pixels wide. `stitch` puts the cross-stitch lines on each square.
export function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: string[],
  box: Box,
  x: number,
  y: number,
  cell: number,
  theme: Theme,
  glow = 0,
  stitch = true,
) {
  const palette = glowPalette(PALETTES[theme], glow);
  const line = Math.max(1, Math.round(cell / 8));
  ctx.imageSmoothingEnabled = false;
  for (let gy = box.y0; gy <= box.y1; gy++) {
    for (let gx = box.x0; gx <= box.x1; gx++) {
      const c = layer[gy * VASE_W + gx];
      if (c === ".") continue;
      const px = x + (gx - box.x0) * cell;
      const py = y + (gy - box.y0) * cell;
      ctx.fillStyle = c.startsWith("#") ? c : palette[c];
      ctx.fillRect(px, py, cell, cell);
      if (stitch) {
        ctx.fillStyle = STITCH_EDGE;
        ctx.fillRect(px, py, cell - line, line);
        ctx.fillRect(px, py, line, cell - line);
        ctx.fillStyle = STITCH_LINE[theme];
        ctx.fillRect(px + cell - line, py, line, cell);
        ctx.fillRect(px, py + cell - line, cell, line);
      }
    }
  }
}

// Paint a pressed arrangement on a canvas element of its own size (whole device pixels per square).
export function paintPressed(canvas: HTMLCanvasElement, layer: string[], cssCell: number, theme: Theme) {
  const box = boxOf(layer);
  const ratio = window.devicePixelRatio || 1;
  const cell = Math.max(2, Math.floor(cssCell * ratio));
  if (!box) {
    canvas.width = canvas.height = 0;
    return;
  }
  canvas.width = boxWidth(box) * cell;
  canvas.height = boxHeight(box) * cell;
  canvas.style.width = `${canvas.width / ratio}px`;
  canvas.style.height = `${canvas.height / ratio}px`;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawLayer(ctx, layer, box, 0, 0, cell, theme, 0, cell >= 4);
}
