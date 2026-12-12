// card.ts: draws the evening "pressed flower" card, like a page from a herbarium,
// in the same Japanese pixel style as the flower: cream paper with a faint square grid,
// crisp squares, no blur and no gradients.
//
// It is arranged like ikebana: one flower, off-centre, in plenty of empty paper, with the
// writing placed low on the opposite side. Nothing is symmetric.
//
// It never shows a meeting title: only how many meetings there were.

import { GRID, GRID_LINE, PALETTES } from "./pixel";
import { FLOWERS, type FlowerId } from "./flowers";
import { glowPalette } from "./sun";
import { seasonFor } from "./seasons";
import { boxHeight, boxOf, boxWidth, drawLayer } from "./pressed";

export interface CardInfo {
  flower: FlowerId; //  the flower that closed the day
  date: Date;
  opened: string; //    "9:58"
  closed: string; //    "19:04"
  meetings: number;
  promise: string; //   what the person promised today ("" if skipped)
  glow: number; //      the sunset glow of the day (0 to 1), so the flower matches what was on screen
}

// ---- sizes (the card is 1080 x 1350, the shape Instagram and Pinterest like)
const W = 1080;
const H = 1350;
const PAPER_CELL = 10; //  the faint grid of the paper
const FLOWER_CELL = 22; // each square of the flower (2 paper squares, plus a little)
const FLOWER_X = 300; //   the flower sits right of centre...
const FLOWER_Y = 170; //   ...and in the upper part
const LEFT = 110; //       the writing starts here, on the left

// ---- colours: the card is always the light palette, so it looks the same wherever it is shared
const INK = "#1f2f5c"; //   navy
const QUIET = "rgba(31, 47, 92, 0.7)";
const PAPER = PALETTES.light.C; // cream
const PAPER_LINE = "rgba(31, 47, 92, 0.07)";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function dayOfYear(d: Date): number {
  return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000);
}

// Cut a sentence into lines that fit in `maxWidth`.
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const tryLine = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(tryLine).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = tryLine;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// The fonts are loaded by the page; make sure they are ready before drawing text with them.
async function fontsReady() {
  await Promise.all([
    document.fonts.load('italic 56px "Kospix"'),
    document.fonts.load('40px "Limkin Pixel"'),
    document.fonts.load('26px "Mono Biletik"'),
    document.fonts.load('24px "Misaki Gothic"'),
  ]);
}

// The paper, its faint grid, and the mounting frame (shared by the pressed card and the herbarium picture).
function paintPaper(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = PAPER_LINE;
  for (let x = 0; x < W; x += PAPER_CELL) ctx.fillRect(x, 0, 1, H);
  for (let y = 0; y < H; y += PAPER_CELL) ctx.fillRect(0, y, W, 1);

  ctx.fillStyle = INK;
  const frame = (inset: number, thick: number) => {
    ctx.fillRect(inset, inset, W - 2 * inset, thick);
    ctx.fillRect(inset, H - inset - thick, W - 2 * inset, thick);
    ctx.fillRect(inset, inset, thick, H - 2 * inset);
    ctx.fillRect(W - inset - thick, inset, thick, H - 2 * inset);
  };
  frame(40, 6);
  frame(60, 2);
}

// ---- the herbarium picture to post: today's arrangement, the date and the micro-season.
// It is built to be safe to share: it is given no meeting names, no notes and no people, so it cannot show any.
export interface ShareInfo {
  date: Date;
  meetings: number; // only how many
  layer: string[]; //  the pressed arrangement (see buildPressed)
  glow: number;
}

export async function renderShare(info: ShareInfo): Promise<HTMLCanvasElement> {
  await fontsReady();
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  paintPaper(ctx);

  ctx.fillStyle = QUIET;
  ctx.font = '26px "Mono Biletik"';
  ctx.textAlign = "left";
  ctx.fillText(`${info.date.getDate()} ${MONTHS[info.date.getMonth()]} ${info.date.getFullYear()}`, LEFT, 118);
  ctx.textAlign = "right";
  ctx.fillText(`No. ${dayOfYear(info.date)}`, W - LEFT, 118);

  // the arrangement sits right of centre and high up, with plenty of empty paper (ma)
  const box = boxOf(info.layer);
  if (box) {
    const cell = Math.max(8, Math.min(18, Math.floor(Math.min(640 / boxWidth(box), 720 / boxHeight(box)))));
    drawLayer(ctx, info.layer, box, W - 130 - boxWidth(box) * cell, 190, cell, "light", info.glow);
  }

  ctx.textAlign = "left";
  const season = seasonFor(info.date);
  ctx.fillStyle = INK;
  ctx.font = '24px "Misaki Gothic"';
  ctx.fillText(season.shownAs ?? season.ja, LEFT, 1246);
  ctx.fillStyle = QUIET;
  ctx.font = '20px "Mono Biletik"';
  ctx.fillText(season.en, LEFT, 1272);
  ctx.font = '26px "Mono Biletik"';
  ctx.fillText(info.meetings === 1 ? "1 meeting" : `${info.meetings} meetings`, LEFT, 1190);
  return canvas;
}

export async function renderCard(info: CardInfo): Promise<HTMLCanvasElement> {
  await fontsReady();
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.textBaseline = "alphabetic";

  // ---- paper with a faint square grid, and a plain frame like a mounted sheet
  paintPaper(ctx);

  // ---- the top line: the date on the left, the specimen number on the right
  ctx.fillStyle = QUIET;
  ctx.font = '26px "Mono Biletik"';
  ctx.textAlign = "left";
  ctx.fillText(`${info.date.getDate()} ${MONTHS[info.date.getMonth()]} ${info.date.getFullYear()}`, LEFT, 118);
  ctx.textAlign = "right";
  ctx.fillText(`No. ${dayOfYear(info.date)}`, W - LEFT, 118);

  // ---- the pressed flower: its fully open picture, with the day's sunset glow
  const flower = FLOWERS[info.flower];
  const chart = flower.frames[flower.frames.length - 1];
  const colours = glowPalette(PALETTES.light, info.glow);
  const line = 2;
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const letter = chart[y][x];
      if (letter === ".") continue;
      const px = FLOWER_X + x * FLOWER_CELL;
      const py = FLOWER_Y + y * FLOWER_CELL;
      ctx.fillStyle = colours[letter];
      ctx.fillRect(px, py, FLOWER_CELL, FLOWER_CELL);
      ctx.fillStyle = GRID_LINE.light;
      ctx.fillRect(px + FLOWER_CELL - line, py, line, FLOWER_CELL);
      ctx.fillRect(px, py + FLOWER_CELL - line, FLOWER_CELL, line);
    }
  }

  // ---- the label under the flower, on the left
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = 'italic 56px "Kospix"';
  ctx.fillText(flower.latin, LEFT, 960);

  ctx.font = '40px "Limkin Pixel"';
  ctx.fillText(flower.name, LEFT, 1014);

  ctx.fillStyle = QUIET;
  ctx.font = '26px "Mono Biletik"';
  ctx.fillText(`Opened ${info.opened}, closed ${info.closed}`, LEFT, 1068);
  ctx.fillText(info.meetings === 0 ? "No meetings" : info.meetings === 1 ? "1 meeting" : `${info.meetings} meetings`, LEFT, 1106);

  if (info.promise.trim()) {
    ctx.fillStyle = INK;
    ctx.font = '32px "Limkin Pixel"';
    const lines = wrap(ctx, `Promise: ${info.promise.trim()}`, W - 2 * LEFT - 120).slice(0, 2);
    lines.forEach((l, i) => ctx.fillText(l, LEFT, 1160 + i * 40));
  }

  // ---- today's Japanese micro-season, small, at the bottom
  const season = seasonFor(info.date);
  ctx.fillStyle = INK;
  ctx.font = '24px "Misaki Gothic"';
  ctx.fillText(season.shownAs ?? season.ja, LEFT, 1246);
  ctx.fillStyle = QUIET;
  ctx.font = '20px "Mono Biletik"';
  ctx.fillText(season.en, LEFT, 1272);

  return canvas;
}

// The card as PNG bytes, ready to be saved.
export function cardToPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) return reject(new Error("could not make the card image"));
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, "image/png");
  });
}
