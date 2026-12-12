import { describe, expect, it } from "vitest";
import { FEELINGS, petalShades } from "./feelings";
import { boxQuestion, sortedLines } from "./notes";

describe("feelings", () => {
  it("has the six feelings from the plan, in order", () => {
    expect(FEELINGS.map((f) => f.label)).toEqual(["calm", "glad", "tired", "worried", "stuck", "fired up"]);
  });

  it("gives every feeling its own petal colours in light and dark", () => {
    const seen = new Set<string>();
    for (const f of FEELINGS) {
      for (const theme of ["light", "dark"] as const) {
        const s = petalShades(f.id, theme)!;
        expect(s.P).toMatch(/^#[0-9a-f]{6}$/);
        expect(s.S).toMatch(/^#[0-9a-f]{6}$/);
        expect(s.D).toMatch(/^#[0-9a-f]{6}$/);
        seen.add(`${theme}${s.D}`);
      }
    }
    expect(seen.size).toBe(12); // no two feelings share a deep petal colour
  });

  it("changes nothing when no feeling is chosen", () => {
    expect(petalShades(null, "light")).toBeNull();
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
