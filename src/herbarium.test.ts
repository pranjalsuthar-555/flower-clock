// Tests for step 1d, the herbarium: pages, the Friday page, searching, "last time", and gentle arrangement.
// Run them with:  npm.cmd test

import { describe, expect, it } from "vitest";
import {
  allPages,
  autoArrange,
  dayPages,
  hourCounts,
  lastTimeLines,
  linesOf,
  mondayOf,
  searchNotes,
  weekPages,
  type HerbNote,
} from "./herbariumPages";
import { SEASON_STEM_ID, stemsForDay } from "./stems";
import { seasonFor } from "./seasons";
import { GUIDES, guidesFilled } from "./vaseShape";
import { boxOf } from "./pressed";

let next = 1;
function note(day: Date, hour: number, name: string, extra: Partial<HerbNote> = {}): HerbNote {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, 0).getTime();
  return {
    id: next++,
    name,
    startedMs: start,
    endedMs: start + 30 * 60000,
    hour,
    people: [],
    feeling: "",
    body: "",
    status: "saved",
    drawers: null,
    ...extra,
  };
}
const drawers = (d: Partial<NonNullable<HerbNote["drawers"]>>) => ({ decided: [], todo: [], people: [], money: [], feelings: [], ...d });

// December 2026: Mon 7, Tue 8, Wed 9, Thu 10, Fri 11, Sat 12.
const d = (day: number) => new Date(2026, 11, day, 12);

describe("pages", () => {
  const notes = [
    note(d(8), 14, "Standup"),
    note(d(8), 9, "Design review"),
    note(d(10), 11, "Client call"),
  ];
  it("makes one page per day, newest first, with the earliest meeting first on the page", () => {
    const pages = dayPages(notes);
    expect(pages.map((p) => p.key)).toEqual(["2026-12-10", "2026-12-08"]);
    expect(pages[1].notes.map((n) => n.name)).toEqual(["Design review", "Standup"]);
  });
  it("counts meetings by the hour they started", () => {
    expect(hourCounts(notes).find((c) => c.hour === 9)?.count).toBe(1);
  });
  it("finds the Monday of any day of a week", () => {
    expect(mondayOf(d(12)).getDate()).toBe(7);
    expect(mondayOf(d(7)).getDate()).toBe(7);
    expect(mondayOf(new Date(2026, 11, 13, 12)).getDate()).toBe(7); // a Sunday belongs to the week before it
  });
});

describe("the Friday page", () => {
  const notes = [note(d(8), 9, "Mon-ish"), note(d(10), 11, "Thu")];
  it("is not there before Friday, and is there from Friday on", () => {
    expect(weekPages(dayPages(notes), d(10))).toHaveLength(0); // Thursday
    expect(weekPages(dayPages(notes), d(11))).toHaveLength(1); // Friday
    expect(weekPages(dayPages(notes), d(12))).toHaveLength(1); // Saturday
  });
  it("shows the whole week, Monday first, and is named by its Friday", () => {
    const [week] = weekPages(dayPages(notes), d(11));
    expect(week.key).toBe("2026-12-11");
    expect(week.days.map((p) => p.key)).toEqual(["2026-12-08", "2026-12-10"]);
  });
  it("is made for every older week too", () => {
    const old = [note(new Date(2026, 10, 3, 12), 9, "Old"), ...notes];
    expect(weekPages(dayPages(old), d(11)).map((w) => w.key)).toEqual(["2026-12-11", "2026-11-06"]);
  });
  it("sits just above its Friday in the list, newest first", () => {
    const withFriday = [...notes, note(d(11), 10, "Friday call")];
    const kinds = allPages(withFriday, d(11)).map((p) => (p.kind === "week" ? `week ${p.week.key}` : p.page.key));
    expect(kinds).toEqual(["week 2026-12-11", "2026-12-11", "2026-12-10", "2026-12-08"]);
  });
});

describe("searching", () => {
  const notes = [
    note(d(8), 9, "Design review", {
      people: ["Lena Fischer", "arjun"],
      body: "Lena wants the logo by Friday. Invoice for 800 euros.",
      drawers: drawers({ todo: ["Send logo by Friday"], money: ["800 euros"], decided: ["Use the blue logo"], people: ["Lena"] }),
    }),
    note(d(10), 11, "Standup", {
      people: ["Sam"],
      body: "Sam will send the invoice template.",
      drawers: drawers({ todo: ["Sam sends the invoice template"], feelings: ["calm"] }),
    }),
    note(d(11), 14, "Quiet call", { status: "waiting", people: ["Lena Fischer"] }),
  ];
  it("finds a person, even by first name, and shows the newest first", () => {
    const hits = searchNotes(notes, "lena");
    expect(hits.map((h) => h.note.name)).toEqual(["Quiet call", "Design review"]);
  });
  it("finds a word in the note or its lines", () => {
    const hits = searchNotes(notes, "invoice");
    expect(hits.map((h) => h.note.name)).toEqual(["Standup", "Design review"]);
    expect(hits[0].lines.map((l) => l.text)).toEqual(["Sam sends the invoice template"]);
  });
  it("finds a word that is only in the note's own words, with a snippet", () => {
    const hits = searchNotes(notes, "euros");
    expect(hits).toHaveLength(1);
    expect(hits[0].lines.map((l) => l.drawer)).toEqual(["Money"]);
  });
  it("finds a whole drawer by name, in the ways people write it", () => {
    for (const q of ["To do", "todo", "to-do", "TO DO"]) {
      const hits = searchNotes(notes, q);
      expect(hits.map((h) => h.note.name)).toEqual(["Standup", "Design review"]);
      expect(hits[0].lines.every((l) => l.drawer === "To do")).toBe(true);
    }
    expect(searchNotes(notes, "decided")).toHaveLength(1);
    expect(searchNotes(notes, "money")).toHaveLength(1);
  });
  it("mixes a drawer and a word", () => {
    const hits = searchNotes(notes, "to do lena");
    expect(hits.map((h) => h.note.name)).toEqual(["Design review"]);
    expect(hits[0].lines.map((l) => l.text)).toEqual(["Send logo by Friday"]);
  });
  it("finds nothing for nothing, and nothing for a word that is not there", () => {
    expect(searchNotes(notes, "   ")).toEqual([]);
    expect(searchNotes(notes, "zebra")).toEqual([]);
  });
  it("lists the lines of a note drawer by drawer", () => {
    expect(linesOf(notes[0]).map((l) => l.drawer)).toEqual(["Decided", "To do", "People", "Money"]);
  });
});

describe("last time", () => {
  const notes = [
    note(d(7), 9, "Older", { people: ["Lena Fischer"], drawers: drawers({ decided: ["Old decision"], todo: ["Old to do"] }) }),
    note(d(10), 9, "Newer", { people: ["Lena Fischer"], drawers: drawers({ decided: ["Use the blue logo"], todo: ["Send logo"] }) }),
    note(d(9), 9, "Someone else", { people: ["Sam"], drawers: drawers({ todo: ["Sam's thing"] }) }),
  ];
  it("shows the 2 newest Decided and To do lines with that person", () => {
    expect(lastTimeLines(notes, ["Lena Fischer"])).toEqual({ person: "Lena Fischer", lines: ["Use the blue logo", "Send logo"] });
  });
  it("is quiet for someone you have not met", () => {
    expect(lastTimeLines(notes, ["Mina"])).toBeNull();
    expect(lastTimeLines(notes, [])).toBeNull();
  });
  it("matches names however they are written, and takes the first guest you have met", () => {
    expect(lastTimeLines(notes, ["Mina", "lena fischer"])?.person).toBe("lena fischer");
  });
  it("skips meetings with no sorted lines, and uses only Decided and To do", () => {
    const only = [note(d(10), 9, "Chat", { people: ["Kai"], drawers: drawers({ money: ["5 euros"], feelings: ["happy"] }) })];
    expect(lastTimeLines(only, ["Kai"])).toBeNull();
    expect(lastTimeLines([note(d(10), 9, "Waiting", { people: ["Kai"], status: "waiting" })], ["Kai"])).toBeNull();
  });
  it("takes lines from older meetings when the newest has fewer than 2", () => {
    const some = [
      note(d(10), 9, "A", { people: ["Kai"], drawers: drawers({ todo: ["Newest"] }) }),
      note(d(8), 9, "B", { people: ["Kai"], drawers: drawers({ decided: ["Older"] }) }),
    ];
    expect(lastTimeLines(some, ["Kai"])?.lines).toEqual(["Newest", "Older"]);
  });
});

describe("a day nobody arranged", () => {
  const rows = [9, 10, 14, 15, 16].map((h, i) => ({ id: i + 1, startedMs: h, endedMs: h + 1, hour: h, feeling: "" }));
  const stems = stemsForDay(rows, [], seasonFor(d(11)));
  it("sets the first three stems on the three lines of ikebana", () => {
    const placed = autoArrange(stems.slice(0, 3), {});
    const heads = Object.values(placed).map((p) => ({ x: p.hx, y: p.hy }));
    expect(guidesFilled(heads)).toEqual({ shin: true, soe: true, hikae: true });
  });
  it("finds quiet spots for the rest, none on top of another", () => {
    const placed = autoArrange(stems, {});
    const heads = Object.values(placed);
    expect(heads).toHaveLength(5);
    for (let i = 0; i < heads.length; i++)
      for (let j = i + 1; j < heads.length; j++) expect(Math.hypot(heads[i].hx - heads[j].hx, heads[i].hy - heads[j].hy)).toBeGreaterThan(3);
  });
  it("never moves a stem you placed yourself, and does not place the season's stem on its own", () => {
    const mine = { "1": { hx: 50, hy: 10, pin: 6 } };
    const placed = autoArrange(stems, mine);
    expect(placed["1"]).toEqual(mine["1"]);
    expect(placed[SEASON_STEM_ID]).toBeUndefined();
    expect(GUIDES).toHaveLength(3);
  });
  it("keeps a season's stem you did place", () => {
    const placed = autoArrange(stems, { [SEASON_STEM_ID]: { hx: 40, hy: 12, pin: 4 } });
    expect(placed[SEASON_STEM_ID]).toBeDefined();
  });
});

describe("the pressed picture", () => {
  it("has no box when nothing is drawn, and a box with a margin when something is", () => {
    expect(boxOf(Array(72 * 64).fill("."))).toBeNull();
    const layer = Array<string>(72 * 64).fill(".");
    layer[10 * 72 + 20] = "G";
    expect(boxOf(layer, 1)).toEqual({ x0: 19, y0: 9, x1: 21, y1: 11 });
  });
});
