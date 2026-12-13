// palette.test.ts: Kenzan has 7 colours and nothing else; light and feelings are only dots of those colours.
import { describe, expect, it } from "vitest";
import { COLOUR, PALETTES, BAYER4, dotted, resolveColour } from "./pixel";
import { petalShades } from "./feelings";

const SEVEN = Object.values(COLOUR);

describe("the 7 colours", () => {
  it("are cobalt, white, cream, sakura, hot pink, navy and leaf green", () => {
    expect(COLOUR).toEqual({ cobalt: "#2b59c3", white: "#ffffff", cream: "#f6f1e7", sakura: "#f4b6c8", hot: "#e8559a", navy: "#1b2140", leaf: "#4f8b4c" });
  });

  it("are the only colours any chart letter can be", () => {
    for (const hex of Object.values(PALETTES.light)) expect(SEVEN).toContain(hex);
  });

  it("have no dark-mode set any more", () => {
    expect(Object.keys(PALETTES)).toEqual(["light"]);
  });
});

describe("dots", () => {
  it("turn a dotted colour into a Bayer 4 by 4 pattern of two of the 7 colours", () => {
    const spec = dotted(COLOUR.sakura, COLOUR.cobalt, 8);
    let dots = 0;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (resolveColour(spec, x, y) === COLOUR.cobalt) dots++;
    expect(dots).toBe(8);
    expect(resolveColour(spec, 0, 0)).toBe(resolveColour(spec, 4, 8)); // the pattern repeats every 4 squares
    expect(BAYER4.flat().sort((a, b) => a - b)).toEqual([...Array(16).keys()]);
  });

  it("level 0 is all base and level 16 is all dots", () => {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        expect(resolveColour(dotted(COLOUR.cream, COLOUR.hot, 0), x, y)).toBe(COLOUR.cream);
        expect(resolveColour(dotted(COLOUR.cream, COLOUR.hot, 16), x, y)).toBe(COLOUR.hot);
      }
    }
  });

  it("a plain colour stays plain", () => {
    expect(resolveColour(COLOUR.navy, 3, 5)).toBe(COLOUR.navy);
  });

  it("every feeling's petals resolve to our colours only", () => {
    for (const id of ["calm", "glad", "tired", "worried", "stuck", "fired up"] as const) {
      const s = petalShades(id)!;
      for (const spec of [s.P, s.S, s.D]) {
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) expect(SEVEN).toContain(resolveColour(spec, x, y));
      }
    }
  });
});
