// sprites.ts: flowers that are real pictures (made with Leonardo, cleaned by tools/pixelize), not letter charts.
//
// Each picture is one pixel grid drawn at a whole-number scale (140 x 2, 120 x 3 or 110 x 4). To keep every square crisp
// on any screen, the page reads the picture back down to its grid (one colour per square) and paints the grid itself.
// Flowers with no pictures yet keep their old letter charts.

import type { FlowerId } from "./flowers";
import { pictureSet, type WidgetSize } from "./profile";

const FILES = import.meta.glob("./assets/flowers/*.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

// The flowers that have pictures, and how many growth stages each has (stage 1 = closed bud).
export const SPRITE_STAGES: Partial<Record<FlowerId, number>> = { lily: 6 };

const grids = new Map<string, HTMLCanvasElement>(); // "lily/3/medium" -> grid x grid canvas, one pixel per square

export const hasSprites = (flower: FlowerId) => SPRITE_STAGES[flower] !== undefined;

// Which stage (1..N) a frame (0..FRAME_COUNT-1) shows. Today they match one to one.
export const stageFor = (flower: FlowerId, frame: number) =>
  Math.min(SPRITE_STAGES[flower] ?? 1, Math.max(1, Math.round(frame) + 1));

const keyOf = (flower: FlowerId, stage: number, grid: number) => `${flower}/${stage}/${grid}`;

const pictureUrl = (flower: FlowerId, stage: number, grid: number, scale: number): string | undefined =>
  FILES[`./assets/flowers/${flower}-${stage}-${grid}x${scale}.png`];

// Load every picture of a flower at one size and boil each down to its grid. Call this before painting.
export async function loadSprites(size: WidgetSize, ratio: number): Promise<void> {
  const [, grid, scale] = pictureSet(size, ratio);
  const jobs: Promise<void>[] = [];
  for (const flower of Object.keys(SPRITE_STAGES) as FlowerId[]) {
    for (let stage = 1; stage <= (SPRITE_STAGES[flower] ?? 0); stage++) {
      const key = keyOf(flower, stage, grid);
      const url = pictureUrl(flower, stage, grid, scale);
      if (grids.has(key) || !url) continue;
      jobs.push(
        new Promise((done) => {
          const img = new Image();
          img.onload = () => {
            const big = document.createElement("canvas");
            big.width = img.width;
            big.height = img.height;
            const bctx = big.getContext("2d", { willReadFrequently: true })!;
            bctx.imageSmoothingEnabled = false;
            bctx.drawImage(img, 0, 0);
            const source = bctx.getImageData(0, 0, img.width, img.height).data;
            const small = document.createElement("canvas");
            small.width = grid;
            small.height = grid;
            const sctx = small.getContext("2d")!;
            const out = sctx.createImageData(grid, grid);
            for (let y = 0; y < grid; y++) {
              for (let x = 0; x < grid; x++) {
                const from = ((y * scale) * img.width + x * scale) * 4; // the top-left pixel of this square
                const to = (y * grid + x) * 4;
                out.data[to] = source[from];
                out.data[to + 1] = source[from + 1];
                out.data[to + 2] = source[from + 2];
                out.data[to + 3] = source[from + 3];
              }
            }
            sctx.putImageData(out, 0, 0);
            grids.set(key, small);
            done();
          };
          img.onerror = () => done(); // a missing picture just means the old chart is used
          img.src = url;
        })
      );
    }
  }
  await Promise.all(jobs);
}

// The grid canvas for one picture, or null if it has not been loaded.
export const spriteGrid = (flower: FlowerId, stage: number, size: WidgetSize, ratio: number) =>
  grids.get(keyOf(flower, stage, pictureSet(size, ratio)[1])) ?? null;

// The three colours a feeling can change: the petal base (cream), the middle shade (sakura) and the tips (hot pink).
export const SPRITE_PETALS = { P: [0xf6, 0xf1, 0xe7], S: [0xf4, 0xb6, 0xc8], D: [0xe8, 0x55, 0x9a] } as const;
