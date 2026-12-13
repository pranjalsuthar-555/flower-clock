// widget.test.ts: the three flower sizes and their pictures.
import { describe, expect, it } from "vitest";
import { WIDGET_SIZES, pictureSet, type WidgetSize } from "./profile";
import { SPRITE_STAGES } from "./sprites";

const SIZES = Object.keys(WIDGET_SIZES) as WidgetSize[];
const FILES = import.meta.glob("./assets/flowers/*.png", { eager: true, query: "?url", import: "default" });

describe("widget sizes", () => {
  it("are Small 280, Medium 360 and Large 440", () => {
    expect(SIZES.map((s) => WIDGET_SIZES[s].px)).toEqual([280, 360, 440]);
  });

  it("every picture set is a whole number of squares: grid x scale = device pixels", () => {
    for (const s of SIZES) for (const [dev, grid, scale] of WIDGET_SIZES[s].sets) expect(grid * scale).toBe(dev);
  });

  it("each size has a set for 100, 125, 150 and 200 percent screens, and each set fills the window", () => {
    for (const s of SIZES) {
      for (const ratio of [1, 1.25, 1.5, 2]) {
        const [dev] = pictureSet(s, ratio);
        expect(dev).toBe(Math.round(WIDGET_SIZES[s].px * ratio));
      }
    }
  });

  it("an odd screen scale falls back to the biggest set that still fits", () => {
    expect(pictureSet("medium", 1.1)[0]).toBe(360);
    expect(pictureSet("medium", 0.9)[0]).toBe(360); // never smaller than the first set
  });

  it("every lily stage has a picture in every set", () => {
    for (const s of SIZES) {
      for (const [, grid, scale] of WIDGET_SIZES[s].sets) {
        for (let stage = 1; stage <= (SPRITE_STAGES.lily ?? 0); stage++) {
          expect(FILES[`./assets/flowers/lily-${stage}-${grid}x${scale}.png`], `lily-${stage}-${grid}x${scale}`).toBeDefined();
        }
      }
    }
  });
});
