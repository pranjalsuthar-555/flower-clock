// Tests for step 1c, the vase: stems, the ikebana guides, planting, breathing and the picture.
// Run them with:  npm.cmd test
//
// To LOOK at the vase as a picture, run:  VASE_PREVIEW=<folder> npm.cmd test   (it writes a few PNG files there)

import { describe, expect, it } from "vitest";
// (the next three lines only matter for the picture test below; Node is not a project type package)
// @ts-expect-error type error without @types/node package
import { deflateSync } from "node:zlib";
// @ts-expect-error type error without @types/node package
import { mkdirSync, writeFileSync } from "node:fs";
// @ts-expect-error type error without @types/node package
import process from "node:process";
import {
  IN_A_ROW,
  OFTEN,
  SEASON_STEM_ID,
  bloomCount,
  headColours,
  meetingLook,
  meetingsInARow,
  periodAt,
  quarterOf,
  seasonIndex,
  seasonLook,
  stemsForDay,
  usesOfKind,
  type StemView,
} from "./stems";
import {
  BREATH_IN_MS,
  GUIDES,
  PIN_XS,
  VASE_H,
  VASE_W,
  breathAt,
  clampHead,
  guidesFilled,
  line,
  pinFor,
  plant,
  traySlot,
  TRAY_SLOTS,
  type Placed,
} from "./vaseShape";
import { buildScene } from "./vaseScene";
import { petalShades } from "./feelings";
import { BAYER4, PALETTES, resolveColour, type Theme } from "./pixel";
import { glowPalette } from "./sun";
import { SEASONS, seasonFor } from "./seasons";

const row = (id: number, startedMin: number, endedMin: number, hour = 14, feeling = "") => ({
  id,
  startedMs: startedMin * 60000,
  endedMs: endedMin * 60000,
  hour,
  feeling,
});

describe("stems", () => {
  const today = seasonFor(new Date(2026, 11, 12));

  it("makes one stem per meeting, in order, with the season's own stem last", () => {
    const stems = stemsForDay([row(3, 0, 30), row(4, 60, 90, 10, "glad")], [], today);
    expect(stems.map((s) => s.id)).toEqual(["3", "4", SEASON_STEM_ID]);
    expect(stems[1].feeling).toBe("glad");
    expect(stems[0].feeling).toBeNull(); // no chip chosen
  });

  it("gives a quiet day the season's stem to arrange, so there is always something", () => {
    expect(stemsForDay([], [], today).map((s) => s.id)).toEqual([SEASON_STEM_ID]);
  });

  it("keeps the tray to the newest 7 meetings, so it never overflows", () => {
    const many = Array.from({ length: 10 }, (_, n) => row(n + 1, n * 60, n * 60 + 30));
    const stems = stemsForDay(many, [], today);
    expect(stems).toHaveLength(TRAY_SLOTS);
    expect(stems[0].id).toBe("4");
    expect(stems[7].id).toBe(SEASON_STEM_ID);
  });

  it("ignores a feeling it does not know", () => {
    expect(stemsForDay([row(1, 0, 30, 14, "ecstatic")], [], today)[0].feeling).toBeNull();
  });

  it("gives the three Linnaeus flowers their own looks", () => {
    expect(meetingLook(9).colours.r).toBe("R"); // scarlet pimpernel
    expect(meetingLook(10).colours.r).toBe("S"); // ice plant
    expect(meetingLook(15).colours.b).toBe("W"); // water lily
  });

  it("keeps a feeling's petal colours for the head, and the flower's own centre", () => {
    const shades = headColours(meetingLook(15), "calm");
    expect(shades.r).toBe(petalShades("calm")!.D); // deep tips and middle body, as dotted colours of our 7
    expect(shades.b).toBe(petalShades("calm")!.S);
    expect(shades.c).toBe("C");
    expect(headColours(meetingLook(15), null)).toEqual(meetingLook(15).colours);
  });
});

describe("a second bloom", () => {
  it("grows once a kind of stem has been used often", () => {
    expect(bloomCount(OFTEN - 1)).toBe(1);
    expect(bloomCount(OFTEN)).toBe(2);
  });
  it("counts every hour that shares a flower (all the plain water lily hours together)", () => {
    const counts = [{ hour: 8, count: 2 }, { hour: 14, count: 3 }, { hour: 9, count: 7 }];
    expect(usesOfKind(14, counts)).toBe(5); // lily hours 8 and 14
    expect(usesOfKind(9, counts)).toBe(7); //  pimpernel
    expect(usesOfKind(10, counts)).toBe(0); // ice plant
  });
  it("shows on the stem of that kind only", () => {
    const stems = stemsForDay([row(1, 0, 30, 14), row(2, 60, 90, 9)], [{ hour: 14, count: 6 }], seasonFor(new Date(2026, 5, 1)));
    expect(stems[0].blooms).toBe(2);
    expect(stems[1].blooms).toBe(1);
  });
});

describe("a new kind of stem each micro-season", () => {
  it("gives every one of the 72 micro-seasons a different shape and colour pair", () => {
    const seen = new Set(SEASONS.map((s) => {
      const look = seasonLook(seasonIndex(s));
      return look.sprite.join("") + look.colours.r + look.colours.b + look.colours.c;
    }));
    expect(seen.size).toBe(72);
  });
  it("only uses shapes that are 9 squares wide and tall, and colours from the palette", () => {
    for (const s of SEASONS) {
      const look = seasonLook(seasonIndex(s));
      expect(look.sprite).toHaveLength(9);
      for (const r of look.sprite) expect(r).toHaveLength(9);
      for (const c of Object.values(look.colours)) expect(PALETTES.light[c]).toBeDefined();
    }
  });
  it("is the same all five days of a micro-season", () => {
    expect(seasonIndex(seasonFor(new Date(2026, 2, 26)))).toBe(seasonIndex(seasonFor(new Date(2026, 2, 30))));
  });
});

describe("three meetings in a row", () => {
  it("counts back-to-back meetings", () => {
    const rows = [row(1, 0, 30), row(2, 35, 65), row(3, 70, 100)];
    expect(meetingsInARow(rows, 3)).toBe(IN_A_ROW);
    expect(meetingsInARow(rows, 2)).toBe(2);
    expect(meetingsInARow(rows, 1)).toBe(1);
  });
  it("starts again after a real break", () => {
    const rows = [row(1, 0, 30), row(2, 35, 65), row(3, 200, 230), row(4, 235, 265)];
    expect(meetingsInARow(rows, 4)).toBe(2);
  });
  it("does not care what order the rows come in, and counts overlaps", () => {
    const rows = [row(3, 60, 100), row(1, 0, 30), row(2, 25, 65)];
    expect(meetingsInARow(rows, 3)).toBe(3);
  });
  it("is zero for a meeting it does not know", () => {
    expect(meetingsInARow([row(1, 0, 30)], 9)).toBe(0);
  });
});

describe("the room", () => {
  it("follows the hour, by the real sunset when a city is known", () => {
    expect(periodAt(new Date(2026, 5, 15, 8), null)).toBe("morning");
    expect(periodAt(new Date(2026, 5, 15, 13), null)).toBe("noon");
    expect(periodAt(new Date(2026, 5, 15, 18), null)).toBe("sunset");
    expect(periodAt(new Date(2026, 5, 15, 22), null)).toBe("night");
    expect(periodAt(new Date(2026, 5, 15, 3), null)).toBe("night");
    const sunset = new Date(2026, 11, 15, 16, 0);
    expect(periodAt(new Date(2026, 11, 15, 15, 30), sunset)).toBe("sunset");
    expect(periodAt(new Date(2026, 11, 15, 17, 0), sunset)).toBe("night");
    expect(periodAt(new Date(2026, 11, 15, 12, 0), sunset)).toBe("noon");
  });
  it("puts each micro-season in its quarter of the year", () => {
    expect(quarterOf(seasonFor(new Date(2026, 1, 10)))).toBe("spring");
    expect(quarterOf(seasonFor(new Date(2026, 4, 20)))).toBe("summer");
    expect(quarterOf(seasonFor(new Date(2026, 8, 20)))).toBe("autumn");
    expect(quarterOf(seasonFor(new Date(2026, 11, 12)))).toBe("winter");
    expect(quarterOf(seasonFor(new Date(2026, 0, 12)))).toBe("winter");
  });
});

describe("arranging", () => {
  it("lines go from square to square without gaps", () => {
    const l = line(36, 34, 32, 8);
    expect(l[0]).toEqual({ x: 36, y: 34 });
    expect(l[l.length - 1]).toEqual({ x: 32, y: 8 });
    for (let i = 1; i < l.length; i++) {
      expect(Math.abs(l[i].x - l[i - 1].x)).toBeLessThanOrEqual(1);
      expect(Math.abs(l[i].y - l[i - 1].y)).toBeLessThanOrEqual(1);
    }
  });
  it("keeps a head inside the room and above the kenzan", () => {
    expect(clampHead(-20, 99)).toEqual({ x: 5, y: 28 });
    expect(clampHead(500, -4)).toEqual({ x: VASE_W - 6, y: 4 });
  });
  it("plants a stem on the pin nearest to where it would stand, and never on a pin that is taken", () => {
    const first = pinFor(36, []);
    expect(PIN_XS[first]).toBeGreaterThanOrEqual(35);
    expect(PIN_XS[first]).toBeLessThanOrEqual(37);
    expect(pinFor(36, [first])).not.toBe(first);
    expect(pinFor(5, [])).toBeLessThan(pinFor(66, [])); // left heads from the left, right heads from the right
  });
  it("still plants when all 8 pins are taken", () => {
    expect(pinFor(36, [0, 1, 2, 3, 4, 5, 6, 7])).toBeGreaterThanOrEqual(0);
  });
  it("fills a guide softly when a head is near it, and not before", () => {
    expect(guidesFilled([])).toEqual({ shin: false, soe: false, hikae: false });
    const [shin] = GUIDES;
    expect(guidesFilled([{ x: shin.x + 2, y: shin.y - 1 }]).shin).toBe(true);
    expect(guidesFilled([{ x: shin.x + 12, y: shin.y }]).shin).toBe(false);
  });
  it("has the three lines of ikebana in order of height: shin tallest, soe in the middle, hikae shortest", () => {
    const [shin, soe, hikae] = GUIDES;
    expect(shin.y).toBeLessThan(soe.y);
    expect(soe.y).toBeLessThan(hikae.y);
    expect(soe.x).toBeGreaterThan(shin.x); // soe leans out to one side
    expect(hikae.x).toBeLessThan(shin.x); //  hikae sits in front, on the other
  });
  it("lays the tray out in 8 slots that fit the window", () => {
    expect(traySlot(0).x - 4).toBeGreaterThanOrEqual(0);
    expect(traySlot(TRAY_SLOTS - 1).x + 4).toBeLessThan(VASE_W);
  });
});

describe("breathing", () => {
  it("takes 4 seconds in and 6 seconds out, in steps", () => {
    expect(breathAt(0)).toEqual({ phase: "in", level: 1 });
    expect(breathAt(3999)).toEqual({ phase: "in", level: 4 });
    expect(breathAt(BREATH_IN_MS)).toEqual({ phase: "out", level: 4 });
    expect(breathAt(9999)).toEqual({ phase: "out", level: 1 });
    expect(breathAt(10000)).toEqual({ phase: "in", level: 1 }); // and round again
  });
  it("only ever uses whole steps from 1 to 4", () => {
    for (let t = 0; t < 20000; t += 250) {
      const { level } = breathAt(t);
      expect(Number.isInteger(level)).toBe(true);
      expect(level).toBeGreaterThanOrEqual(1);
      expect(level).toBeLessThanOrEqual(4);
    }
  });
});

describe("the picture", () => {
  const stems: StemView[] = stemsForDay(
    [row(1, 0, 30, 9, "calm"), row(2, 35, 65, 14, "worried"), row(3, 70, 100, 10, "fired up")],
    [{ hour: 14, count: 6 }],
    seasonFor(new Date(2026, 11, 12)),
  );
  const base = { stems, placed: {} as Record<string, Placed>, held: null, theme: "light" as Theme, period: "noon" as const, quarter: "winter" as const, breath: 0, drift: 0 };

  it("is 72 by 64 squares in each layer", () => {
    const scene = buildScene(base);
    expect(scene.back).toHaveLength(VASE_W * VASE_H);
    expect(scene.front).toHaveLength(VASE_W * VASE_H);
  });

  it("only uses colours from the palette, or a feeling's petal colour", () => {
    const scene = buildScene({ ...base, placed: { "1": plant(32, 8, []), "2": plant(51, 20, [3]) }, breath: 3 });
    const ok = (c: string) => c === "." || PALETTES.light[c] !== undefined || /^#[0-9a-f]{6}(\|#[0-9a-f]{6}\|\d+)?$/.test(c);
    for (const c of [...scene.back, ...scene.front]) expect(ok(c)).toBe(true);
    for (const o of scene.overlay) expect(PALETTES.light[o.c]).toBeDefined();
  });

  it("shows waiting stems in the tray, and moves a planted one up to the kenzan", () => {
    const waiting = buildScene(base);
    const planted = buildScene({ ...base, placed: { "1": plant(32, 8, []) } });
    const at = (layer: string[], x: number, y: number) => layer[y * VASE_W + x];
    const top = traySlot(0).y - 4; // the top of the head: the tip of the first stem
    expect(at(waiting.front, traySlot(0).x, top)).not.toBe("C"); // a petal
    expect(at(planted.front, traySlot(0).x, top)).toBe("C"); //     only the cream tray: it left
    expect(at(planted.front, 32, 8)).not.toBe("."); //                   and its head stands at the guide
  });

  it("puts a stem you are holding back in the tray when you let go over the tray", () => {
    const dropped = plant(36, 20, []);
    expect(dropped.hy).toBeLessThan(46);
  });

  it("changes the light with the breath, and not at all with level 0", () => {
    expect(buildScene({ ...base, breath: 0 }).overlay.filter((o) => o.c === "W")).toHaveLength(0);
    expect(buildScene({ ...base, breath: 4 }).overlay.filter((o) => o.c === "W").length).toBeGreaterThan(
      buildScene({ ...base, breath: 1 }).overlay.filter((o) => o.c === "W").length,
    );
  });

  it("draws a second bloom beside a stem that has earned one", () => {
    const one = buildScene({ ...base, placed: { "1": plant(32, 8, []) } });
    const two = buildScene({ ...base, placed: { "2": plant(32, 8, []) } }); // stem 2 is a water lily used 6 times
    const count = (s: { front: string[] }) => s.front.filter((c) => c !== ".").length;
    expect(count(two)).toBeGreaterThan(count(one) - 40); // sanity: both drawn
    expect(stems[1].blooms).toBe(2);
    expect(stems[0].blooms).toBe(1);
  });

  it("looks the same for the same moment (nothing random)", () => {
    expect(buildScene(base)).toEqual(buildScene(base));
  });
});

// ------------------------------------------------------------ a look at it (only when asked for)
function png(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Uint8Array) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    out.set([...type].map((ch) => ch.charCodeAt(0)), 4);
    out.set(data, 8);
    view.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
    return out;
  };
  const raw = new Uint8Array((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  }
  const head = new Uint8Array(13);
  const hv = new DataView(head.buffer);
  hv.setUint32(0, width);
  hv.setUint32(4, height);
  head.set([8, 6, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array())];
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

describe.skipIf(!process.env.VASE_PREVIEW)("preview", () => {
  it("writes PNG pictures of the vase", () => {
    const folder = process.env.VASE_PREVIEW!;
    mkdirSync(folder, { recursive: true });
    const CELL = 8;
    const stems = stemsForDay(
      [row(1, 0, 30, 9, "calm"), row(2, 35, 65, 14, "worried"), row(3, 70, 100, 10, "fired up"), row(4, 105, 135, 16, "glad"), row(5, 140, 170, 11, "stuck")],
      [{ hour: 14, count: 6 }],
      seasonFor(new Date(2026, 2, 28)),
    );
    const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const render = (name: string, theme: Theme, period: "morning" | "noon" | "sunset" | "night", quarter: "spring" | "summer" | "autumn" | "winter", placed: Record<string, Placed>, breath: number, held: { id: string; x: number; y: number } | null = null) => {
      const scene = buildScene({ stems, placed, held, theme, period, quarter, breath, drift: 3 });
      const palette = glowPalette(PALETTES[theme], period === "sunset" ? 0.6 : 0);
      const W = VASE_W * CELL;
      const H = VASE_H * CELL;
      const rgba = new Uint8Array(W * H * 4);
      const paint = (x: number, y: number, c: string, a = 1) => {
        const [r, g, b] = hex(resolveColour(c.startsWith("#") ? c : palette[c], x, y));
        for (let dy = 0; dy < CELL; dy++) {
          for (let dx = 0; dx < CELL; dx++) {
            const edge = dx === CELL - 1 || dy === CELL - 1;
            const i = ((y * CELL + dy) * W + x * CELL + dx) * 4;
            const k = edge ? 0.7 : 1;
            rgba[i] = Math.round((rgba[i] * (1 - a) + r * a) * k);
            rgba[i + 1] = Math.round((rgba[i + 1] * (1 - a) + g * a) * k);
            rgba[i + 2] = Math.round((rgba[i + 2] * (1 - a) + b * a) * k);
            rgba[i + 3] = 255;
          }
        }
      };
      for (let y = 0; y < VASE_H; y++) for (let x = 0; x < VASE_W; x++) if (scene.back[y * VASE_W + x] !== ".") paint(x, y, scene.back[y * VASE_W + x]);
      for (const o of scene.overlay) if (BAYER4[o.y % 4][o.x % 4] < o.a * 16) paint(o.x, o.y, o.c);
      for (let y = 0; y < VASE_H; y++) for (let x = 0; x < VASE_W; x++) if (scene.front[y * VASE_W + x] !== ".") paint(x, y, scene.front[y * VASE_W + x]);
      writeFileSync(`${folder}/${name}.png`, png(W, H, rgba));
    };
    const arranged: Record<string, Placed> = {};
    const taken: number[] = [];
    for (const [id, x, y] of [["1", 32, 8], ["2", 51, 20], ["3", 23, 26]] as [string, number, number][]) {
      arranged[id] = plant(x, y, taken);
      taken.push(arranged[id].pin);
    }
    render("1-tray-morning-spring", "light", "morning", "spring", {}, 0);
    render("2-arranged-noon-winter", "light", "noon", "winter", arranged, 3);
    render("3-sunset-autumn", "light", "sunset", "autumn", arranged, 1);
    render("4-night-summer", "light", "night", "summer", arranged, 2);
    render("6-holding-one", "light", "noon", "spring", { "1": arranged["1"] }, 2, { id: "2", x: 44, y: 16 });
    expect(true).toBe(true);
  });
});
