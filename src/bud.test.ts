import { describe, expect, it } from "vitest";
import { HOLD_MS, LEAD_MS, budFrame, zoneLabel } from "./bud";
import { FRAME_COUNT } from "./pixel";

const MIN = 60 * 1000;

describe("budFrame", () => {
  it("starts as a closed bud 10 minutes before", () => {
    expect(budFrame(LEAD_MS)).toBe(0);
    expect(budFrame(LEAD_MS + 5 * MIN)).toBe(0); // earlier than that: still a bud
  });

  it("is fully open when the meeting starts, and stays open after", () => {
    expect(budFrame(0)).toBe(FRAME_COUNT - 1);
    expect(budFrame(-3 * MIN)).toBe(FRAME_COUNT - 1);
  });

  it("only ever grows as time passes, one frame at a time, and uses every frame", () => {
    const seen: number[] = [];
    for (let s = LEAD_MS / 1000; s >= 0; s--) {
      const f = budFrame(s * 1000);
      if (seen[seen.length - 1] !== f) seen.push(f);
    }
    expect(seen).toEqual(Array.from({ length: FRAME_COUNT }, (_, i) => i));
  });

  it("holds for a short while after the start", () => {
    expect(HOLD_MS).toBeGreaterThan(0);
  });
});

describe("zoneLabel", () => {
  // 2026-12-14, 10:30 in Mumbai (+05:30) is 05:00 UTC, 06:00 in Berlin
  const start = Date.parse("2026-12-14T10:30:00+05:30");

  it("shows the meeting's clock when it is a different time zone", () => {
    expect(zoneLabel(start, "Europe/Berlin", "Asia/Kolkata")).toBe("6:00 AM Berlin");
  });

  it("keeps the city name tidy", () => {
    expect(zoneLabel(start, "America/New_York", "Asia/Kolkata")).toBe("12:00 AM New York");
  });

  it("says nothing when it is your own time zone", () => {
    expect(zoneLabel(start, "Asia/Kolkata", "Asia/Kolkata")).toBeNull();
  });

  it("says nothing when two zones show the same clock", () => {
    expect(zoneLabel(start, "Asia/Calcutta", "Asia/Kolkata")).toBeNull();
  });

  it("says nothing when there is no time zone, or a name we don't know", () => {
    expect(zoneLabel(start, null, "Asia/Kolkata")).toBeNull();
    expect(zoneLabel(start, undefined, "Asia/Kolkata")).toBeNull();
    expect(zoneLabel(start, "Not/AZone", "Asia/Kolkata")).toBeNull();
  });
});
