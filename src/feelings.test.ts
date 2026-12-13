import { describe, expect, it } from "vitest";
import { FEELINGS, petalShades } from "./feelings";
import { COLOUR } from "./pixel";
import { boxQuestion, sortedLines } from "./notes";

describe("feelings", () => {
  it("has the six feelings from the plan, in order", () => {
    expect(FEELINGS.map((f) => f.label)).toEqual(["calm", "glad", "tired", "worried", "stuck", "fired up"]);
  });

  it("shows every feeling with square dots of our colours, never a new colour", () => {
    const seen = new Set<string>();
    for (const f of FEELINGS) {
      const s = petalShades(f.id)!;
      for (const spec of [s.P, s.S, s.D]) {
        const [base, dot, level] = spec.split("|");
        expect(Object.values(COLOUR)).toContain(base);
        expect(Object.values(COLOUR)).toContain(dot);
        expect(Number(level)).toBeGreaterThanOrEqual(0);
        expect(Number(level)).toBeLessThanOrEqual(16);
      }
      seen.add(s.S);
    }
    expect(seen.size).toBe(6); // no two feelings look the same on the middle petal
  });

  it("changes nothing when no feeling is chosen", () => {
    expect(petalShades(null)).toBeNull();
  });
});

describe("the box", () => {
  it("asks about the meeting by name, and shortens a long one", () => {
    expect(boxQuestion("Design review")).toBe("What's in your head about Design review?");
    expect(boxQuestion("")).toBe("What's in your head about that meeting?");
    expect(boxQuestion("A".repeat(60))).toBe(`What's in your head about ${"A".repeat(31)}...?`);
  });

  it("lists the sorted lines drawer by drawer, skipping empty drawers", () => {
    const lines = sortedLines({
      decided: ["Logo by Friday"],
      todo: ["Send logo"],
      people: [],
      money: ["EUR 800"],
      feelings: ["rushed"],
    });
    expect(lines).toEqual([
      { drawer: "Decided", text: "Logo by Friday" },
      { drawer: "To do", text: "Send logo" },
      { drawer: "Money", text: "EUR 800" },
      { drawer: "Feelings", text: "rushed" },
    ]);
  });

  it("shows at most 8 lines", () => {
    const many = Array.from({ length: 20 }, (_, i) => `item ${i}`);
    expect(sortedLines({ decided: many, todo: [], people: [], money: [], feelings: [] })).toHaveLength(8);
  });
});
