// Tests for the Step 3 logic: hours, sunset, the day clock, and the evening ideas.
// Run them with:  npm.cmd test

import { describe, expect, it } from "vitest";
import { closingFlower, isValidDay, openingFlower, parseTime, splitPeople, type Profile, DEFAULT_PROFILE } from "./profile";
import { glowPalette, glowStrength, sunsetFor, todaysGlow } from "./sun";
import { dayKey, phaseAt, remainingFraction, workFrame } from "./day";
import { dislikeIdea, EMPTY_FEEDBACK, eligibleIdeas, likeIdea, pickIdea, tagWeight } from "./ideas";
import { PALETTES } from "./pixel";
import { SEASONS, seasonFor } from "./seasons";

const at = (h: number, m = 0) => new Date(2026, 5, 15, h, m, 0); // 15 June 2026, local time

describe("times", () => {
  it("reads HH:MM", () => {
    expect(parseTime("09:30")).toBe(570);
    expect(parseTime("9:05")).toBe(545);
    expect(parseTime("25:00")).toBeNull();
    expect(parseTime("abc")).toBeNull();
  });
  it("needs start before end", () => {
    expect(isValidDay({ start: "09:00", end: "18:00" })).toBe(true);
    expect(isValidDay({ start: "18:00", end: "09:00" })).toBe(false);
    expect(isValidDay({ start: "09:00", end: "09:00" })).toBe(false);
  });
  it("splits people names", () => {
    expect(splitPeople("Mina, Dad and Kenji")).toEqual(["Mina", "Dad", "Kenji"]);
    expect(splitPeople("  ")).toEqual([]);
  });
});

describe("Linnaeus flowers", () => {
  it("opens the flower of the hour at or before the start", () => {
    expect(openingFlower("05:00")).toBe("hawksbeard");
    expect(openingFlower("06:30")).toBe("hawksbeard");
    expect(openingFlower("07:00")).toBe("lily");
    expect(openingFlower("08:59")).toBe("lily");
    expect(openingFlower("09:00")).toBe("pimpernel");
    expect(openingFlower("10:00")).toBe("iceplant");
    expect(openingFlower("11:30")).toBe("iceplant");
  });
  it("closes the nearest flower, a tie going to the later one", () => {
    expect(closingFlower("15:00")).toBe("lily");
    expect(closingFlower("17:00")).toBe("lily");
    expect(closingFlower("18:00")).toBe("poppy"); // exactly between 5pm and 7pm
    expect(closingFlower("19:00")).toBe("poppy");
    expect(closingFlower("20:00")).toBe("daylily");
    expect(closingFlower("22:00")).toBe("daylily");
  });
});

describe("sunset", () => {
  it("is worked out offline for a known city, and is later in June in London than in December", () => {
    const june = sunsetFor("london", new Date(2026, 5, 15, 12));
    const dec = sunsetFor("london", new Date(2026, 11, 15, 12));
    expect(june).not.toBeNull();
    expect(dec).not.toBeNull();
    // compare as UTC hours so the test does not depend on the machine's time zone
    expect(june!.getUTCHours()).toBeGreaterThan(dec!.getUTCHours());
  });
  it("gives nothing for an unknown city", () => {
    expect(sunsetFor("nowhere", at(12))).toBeNull();
    expect(todaysGlow("", "18:00", at(12))).toBe(0);
  });
  it("glows most when the day ends at sunset, and not at all when far away", () => {
    const sunset = new Date(2026, 5, 15, 18, 0);
    expect(glowStrength(18 * 60, sunset)).toBe(1);
    expect(glowStrength(18 * 60 + 30, sunset)).toBeCloseTo(0.5);
    expect(glowStrength(21 * 60, sunset)).toBe(0);
    expect(glowStrength(12 * 60, null)).toBe(0);
  });
  it("adds hot pink dots to the light parts at sunset, and never a new colour", () => {
    const same = glowPalette(PALETTES.light, 0);
    expect(same).toBe(PALETTES.light);
    const warm = glowPalette(PALETTES.light, 1);
    expect(warm.W).toBe("#ffffff|#e8559a|4");
    expect(warm.N).toBe(PALETTES.light.N); // outlines stay as they are
    expect(Object.keys(warm)).toEqual(Object.keys(PALETTES.light));
    expect(glowPalette(PALETTES.light, 0.5).W).toBe("#ffffff|#e8559a|2"); // half the glow, half the dots
  });
});

describe("the workday clock", () => {
  const p = { start: "09:00", end: "18:00" };
  it("knows before, during and after", () => {
    expect(phaseAt(at(8, 59), p)).toBe("before");
    expect(phaseAt(at(9, 0), p)).toBe("work");
    expect(phaseAt(at(17, 59), p)).toBe("work");
    expect(phaseAt(at(18, 0), p)).toBe("after");
  });
  it("shows how much of the day is left", () => {
    expect(remainingFraction(at(9, 0), p)).toBe(1);
    expect(remainingFraction(at(13, 30), p)).toBeCloseTo(0.5);
    expect(remainingFraction(at(18, 0), p)).toBe(0);
    expect(remainingFraction(at(20, 0), p)).toBe(0);
  });
  it("moves from fully open to a little open, never a dead flower", () => {
    expect(workFrame(1)).toBe(5);
    expect(workFrame(0)).toBe(2);
    expect(workFrame(0.5)).toBeGreaterThan(workFrame(0.2));
  });
  it("names the day for saving", () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("evening ideas", () => {
  const profile: Profile = { ...DEFAULT_PROFILE, relax: ["food", "walk"], people: "Mina" };

  it("only offers ideas from the ticked things", () => {
    for (const i of eligibleIdeas(profile, EMPTY_FEEDBACK)) expect(["food", "walk"]).toContain(i.tag);
  });
  it("uses a person's name when one was given", () => {
    const texts = new Set<string>();
    for (let k = 0; k < 30; k++) texts.add(pickIdea(profile, EMPTY_FEEDBACK, [], Math.random)!.text);
    expect([...texts].some((t) => t.includes("Mina"))).toBe(true);
  });
  it("never repeats an idea until all were shown", () => {
    const seen: string[] = [];
    const total = eligibleIdeas(profile, EMPTY_FEEDBACK).length;
    for (let k = 0; k < total; k++) {
      const idea = pickIdea(profile, EMPTY_FEEDBACK, seen)!;
      expect(seen).not.toContain(idea.id);
      seen.push(idea.id);
    }
  });
  it("does not suggest the idea just shown when starting over", () => {
    const all = eligibleIdeas(profile, EMPTY_FEEDBACK).map((i) => i.id);
    const next = pickIdea(profile, EMPTY_FEEDBACK, all)!;
    expect(next.id).not.toBe(all[all.length - 1]);
  });
  it("includes their own words", () => {
    const own = { ...profile, ownWords: "pottery" };
    expect(eligibleIdeas(own, EMPTY_FEEDBACK).some((i) => i.id === "own" && i.text.includes("pottery"))).toBe(true);
  });
  it("returns nothing when nothing is ticked and no own words", () => {
    expect(pickIdea({ ...DEFAULT_PROFILE }, EMPTY_FEEDBACK, [])).toBeNull();
  });
  it("learns: more like this raises a tag, not for me hides the idea and lowers the tag", () => {
    const liked = likeIdea(EMPTY_FEEDBACK, "walk");
    expect(tagWeight("walk", liked)).toBeGreaterThan(tagWeight("food", liked));
    const disliked = dislikeIdea(EMPTY_FEEDBACK, "food-1", "food");
    expect(eligibleIdeas(profile, disliked).some((i) => i.id === "food-1")).toBe(false);
    expect(tagWeight("food", disliked)).toBeLessThan(1);
    // many "not for me" never drop a tag to zero
    let fb = EMPTY_FEEDBACK;
    for (let k = 0; k < 20; k++) fb = dislikeIdea(fb, "x" + k, "food");
    expect(tagWeight("food", fb)).toBeGreaterThan(0);
  });
});

describe("Japanese micro-seasons", () => {
  it("has all 72, about 5 days apart", () => {
    expect(SEASONS).toHaveLength(72);
    for (let i = 0; i < SEASONS.length; i++) {
      const a = SEASONS[i];
      const b = SEASONS[(i + 1) % SEASONS.length];
      const days = (Date.UTC(2025, b.month - 1, b.day) - Date.UTC(2025, a.month - 1, a.day)) / 86400000;
      const gap = days < 0 ? days + 365 : days;
      expect(gap).toBeGreaterThanOrEqual(4);
      expect(gap).toBeLessThanOrEqual(6);
    }
  });
  it("finds the season of a date, including the examples in the plan", () => {
    expect(seasonFor(new Date(2026, 11, 12)).ja).toBe("熊蟄穴");
    expect(seasonFor(new Date(2026, 11, 7)).ja).toBe("閉塞成冬"); // early December
    expect(seasonFor(new Date(2026, 11, 11)).ja).toBe("閉塞成冬");
    expect(seasonFor(new Date(2026, 2, 26)).ja).toBe("桜始開"); // late March
    expect(seasonFor(new Date(2026, 0, 1)).ja).toBe("雪下出麦");
    expect(seasonFor(new Date(2026, 11, 31)).ja).toBe("麋角解");
    expect(seasonFor(new Date(2026, 1, 3)).ja).toBe("鶏始乳");
    expect(seasonFor(new Date(2026, 1, 4)).ja).toBe("東風解凍");
  });
  it("gives a hiragana reading for the three names the font cannot print", () => {
    expect(SEASONS.filter((s) => s.shownAs).map((s) => s.ja).sort()).toEqual(["雉始雊", "鱖魚群", "黄鶯睍睆"].sort());
  });
});
