// Tests for step 1e: time zones for the people you work with, and money in your home currency.
// Run them with:  npm.cmd test

import { describe, expect, it } from "vitest";
import {
  allZones, angleOf, clockIn, copyLine, hoverLine, isOpen, nextChange, openAt, openInYourDay,
  pickedMoment, words, zoneCity, zoneForCity, type Person,
} from "./zones";
import {
  convert, findAmounts, format, guessHomeCurrency, parseRates, ratesForToday, type Rates,
} from "./money";

const person = (name: string, city: string, zone: string, start = "09:00", end = "18:00"): Person => ({ name, city, zone, start, end });
const at = (iso: string) => Date.parse(iso);

describe("finding a time zone from the computer's own list", () => {
  it("knows cities that are zones, in any case and with accents", () => {
    expect(zoneForCity("Berlin")).toBe("Europe/Berlin");
    expect(zoneForCity("  berlin, Germany ")).toBe("Europe/Berlin");
    expect(zoneForCity("Zürich")).toBe("Europe/Zurich");
    expect(zoneForCity("São Paulo")).toBe("America/Sao_Paulo");
    expect(zoneForCity("New York")).toBe("America/New_York");
  });
  it("knows cities that share a zone, and other names", () => {
    expect(zoneForCity("Mumbai")).toBe("Asia/Kolkata");
    expect(zoneForCity("Bangalore")).toBe("Asia/Kolkata");
    expect(zoneForCity("San Francisco")).toBe("America/Los_Angeles");
    expect(zoneForCity("Munich")).toBe("Europe/Berlin");
  });
  it("takes a zone name typed in full, and says null for a place it does not know", () => {
    expect(zoneForCity("Asia/Tokyo")).toBe("Asia/Tokyo");
    expect(zoneForCity("Atlantis")).toBeNull();
    expect(zoneForCity("")).toBeNull();
  });
  it("lists the zones, and names a zone's city", () => {
    expect(allZones().length).toBeGreaterThan(50);
    expect(allZones()).toContain("Europe/Berlin");
    expect(zoneCity("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
    expect(zoneCity("Asia/Calcutta")).toBe("Kolkata");
  });
});

describe("what time it is there", () => {
  const noon = at("2026-12-12T11:00:00Z"); // 12:00 in Berlin (winter), 16:30 in India
  it("says the time in words", () => {
    expect(clockIn(noon, "Europe/Berlin")).toBe("12:00 noon");
    expect(clockIn(noon, "Asia/Kolkata")).toBe("4:30 PM");
    expect(words(0)).toBe("12:00 midnight");
    expect(words(22 * 60 + 30)).toBe("10:30 PM");
    expect(words(7 * 60 + 5)).toBe("7:05 AM");
  });
  it("follows summer time by itself", () => {
    expect(clockIn(at("2026-07-01T10:00:00Z"), "Europe/Berlin")).toBe("12:00 noon");
  });
  it("is open from the start minute until the end minute, 9 to 6 unless changed", () => {
    expect(isOpen(9 * 60, "09:00", "18:00")).toBe(true);
    expect(isOpen(17 * 60 + 59, "09:00", "18:00")).toBe(true);
    expect(isOpen(18 * 60, "09:00", "18:00")).toBe(false);
    expect(isOpen(8 * 60 + 59, "09:00", "18:00")).toBe(false);
    expect(isOpen(8 * 60, "07:30", "15:00")).toBe(true);
    expect(openAt(person("Lena", "Berlin", "Europe/Berlin"), noon)).toBe(true);
    expect(openAt(person("Sam", "New York", "America/New_York"), noon)).toBe(false); // 6 AM there
  });
  it("finds when the flower next closes or opens", () => {
    const lena = person("Lena", "Berlin", "Europe/Berlin");
    const closes = nextChange(lena, noon);
    expect(closes.opens).toBe(false);
    expect(clockIn(closes.at, "Europe/Berlin")).toBe("6:00 PM");
    const sam = person("Sam", "New York", "America/New_York");
    const opens = nextChange(sam, noon);
    expect(opens.opens).toBe(true);
    expect(clockIn(opens.at, "America/New_York")).toBe("9:00 AM");
  });
  it("writes the hover line like the plan", () => {
    const lena = person("Lena", "Berlin", "Europe/Berlin");
    expect(hoverLine(lena, noon, "Asia/Kolkata", false)).toBe("Lena, Berlin: 12:00 noon now, closes at 10:30 PM your time");
    const sam = person("Sam", "New York", "America/New_York");
    expect(hoverLine(sam, noon, "Asia/Kolkata", false)).toBe("Sam, New York: 6:00 AM now, opens at 7:30 PM your time");
    expect(hoverLine(lena, noon, "Asia/Kolkata", true)).toContain("12:00 noon then,");
  });
});

describe("picking a time", () => {
  const now = at("2026-12-12T08:12:34Z"); // 13:42 in India
  it("turns a time on your clock into a moment", () => {
    const picked = pickedMoment("16:30", now, "Asia/Kolkata")!;
    expect(clockIn(picked, "Asia/Kolkata")).toBe("4:30 PM");
    expect(clockIn(picked, "Europe/Berlin")).toBe("12:00 noon");
    expect(pickedMoment("nonsense", now, "Asia/Kolkata")).toBeNull();
  });
  it("writes the line to paste in a chat", () => {
    const picked = pickedMoment("16:30", now, "Asia/Kolkata")!;
    const people = [person("Lena", "Berlin", "Europe/Berlin"), person("Sam", "New York", "America/New_York")];
    expect(copyLine(picked, "Asia/Kolkata", "India", people)).toBe("4:30 PM India = 12:00 noon Berlin, 6:00 AM New York");
    expect(copyLine(picked, "Asia/Kolkata", "India", [])).toBe("4:30 PM India");
  });
  it("marks who is closed at the picked time", () => {
    const picked = pickedMoment("16:30", now, "Asia/Kolkata")!;
    expect(openAt(person("Lena", "Berlin", "Europe/Berlin"), picked)).toBe(true);
    expect(openAt(person("Sam", "New York", "America/New_York"), picked)).toBe(false);
  });
});

describe("the ring", () => {
  it("puts noon at the top and midnight at the bottom", () => {
    expect(angleOf(720)).toBeCloseTo(0);
    expect(angleOf(1080)).toBeCloseTo(Math.PI / 2); // 6 PM is on the right
    expect(Math.abs(angleOf(0))).toBeCloseTo(Math.PI);
  });
  it("shows their working hours on your own day", () => {
    const now = at("2026-12-12T11:00:00Z");
    const lena = person("Lena", "Berlin", "Europe/Berlin");
    expect(openInYourDay(lena, now, "Asia/Kolkata")).toEqual({ from: 13 * 60 + 30, to: 22 * 60 + 30 });
  });
});

describe("amounts in a note", () => {
  const read = (t: string) => findAmounts(t).map((f) => [t.slice(f.start, f.end), f.value, f.currency]);
  it("finds the usual ways to write money", () => {
    expect(read("Budget is €800 for now")).toEqual([["€800", 800, "EUR"]]);
    expect(read("USD 1,200 by Friday")).toEqual([["USD 1,200", 1200, "USD"]]);
    expect(read("Paid ¥50,000 today")).toEqual([["¥50,000", 50000, "JPY"]]);
    expect(read("about 800 euros")).toEqual([["800 euros", 800, "EUR"]]);
    expect(read("₹5,000 and $90")).toEqual([["₹5,000", 5000, "INR"], ["$90", 90, "USD"]]);
    expect(read("50,000 JPY")).toEqual([["50,000 JPY", 50000, "JPY"]]);
    expect(read("a £2.5k fee")).toEqual([["£2.5k", 2500, "GBP"]]);
  });
  it("leaves ordinary numbers and words alone", () => {
    expect(read("5 people on 3 teams, 12 meetings, call at 10:30")).toEqual([]);
    expect(read("THE 5 things")).toEqual([]);
    expect(read("")).toEqual([]);
  });
  it("does not swallow a comma after the amount", () => {
    expect(read("€800, then more")).toEqual([["€800", 800, "EUR"]]);
  });
});

describe("rates and conversion", () => {
  const rates: Rates = { date: "2026-12-11", fetchedAt: at("2026-12-12T08:00:00Z"), rates: { EUR: 1, USD: 1.082, INR: 100, JPY: 174.42 } };
  it("converts through the euro", () => {
    expect(convert(800, "EUR", "INR", rates)).toBeCloseTo(80000);
    expect(convert(1082, "USD", "EUR", rates)).toBeCloseTo(1000);
    expect(convert(174.42, "JPY", "INR", rates)).toBeCloseTo(100);
    expect(convert(5, "XXX", "INR", rates)).toBeNull();
  });
  it("writes the amount in the home currency", () => {
    expect(format(80000, "INR")).toBe("INR 80,000"); // no font here has the rupee sign
    expect(format(12.5, "EUR")).toBe("€12.50");
  });
  it("reads Frankfurter's answer, and adds the euro", () => {
    const r = parseRates({ amount: 1, base: "EUR", date: "2026-12-11", rates: { USD: 1.08 } }, 5)!;
    expect(r).toEqual({ date: "2026-12-11", fetchedAt: 5, rates: { USD: 1.08, EUR: 1 } });
    expect(parseRates({ nope: 1 }, 5)).toBeNull();
  });
  it("guesses a home currency from the computer's region", () => {
    expect(guessHomeCurrency("en-IN")).toBe("INR");
    expect(guessHomeCurrency("ja-JP")).toBe("JPY");
    expect(guessHomeCurrency("de-DE")).toBe("EUR");
    expect(guessHomeCurrency("en")).toBe("EUR");
  });
  const fresh = { amount: 1, base: "EUR", date: "2026-12-12", rates: { INR: 101 } };
  function sources(saved: Rates | null, fetched: unknown | "fail", now: number) {
    const calls = { fetches: 0, writes: [] as Rates[] };
    return {
      calls,
      src: {
        read: async () => saved,
        write: async (r: Rates) => void calls.writes.push(r),
        fetchJson: async () => {
          calls.fetches++;
          if (fetched === "fail") throw new Error("offline");
          return fetched;
        },
        now,
      },
    };
  }
  it("fetches once a day: today's saved rates are used without asking again", async () => {
    const { src, calls } = sources(rates, fresh, at("2026-12-12T10:00:00Z"));
    const got = await ratesForToday(src);
    expect(got).toEqual({ rates, offline: false });
    expect(calls.fetches).toBe(0);
  });
  it("asks again on a new day and saves the answer", async () => {
    const { src, calls } = sources(rates, fresh, at("2026-12-13T10:00:00Z"));
    const got = await ratesForToday(src);
    expect(got?.offline).toBe(false);
    expect(got?.rates.rates.INR).toBe(101);
    expect(calls.fetches).toBe(1);
    expect(calls.writes).toHaveLength(1);
  });
  it("uses the last rates when offline, and says so", async () => {
    const { src } = sources(rates, "fail", at("2026-12-13T10:00:00Z"));
    expect(await ratesForToday(src)).toEqual({ rates, offline: true });
  });
  it("has nothing to show when offline on the very first try", async () => {
    const { src } = sources(null, "fail", at("2026-12-13T10:00:00Z"));
    expect(await ratesForToday(src)).toBeNull();
  });
});
