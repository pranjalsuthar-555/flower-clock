// Herbarium.tsx: the herbarium window. Pages by day, newest first, with a page for the whole week on Fridays,
// and a search box that finds notes by person, word or drawer.
//
// A page is made from what is saved on this computer: the meetings and their sorted notes (the notes file)
// and where each stem stood in the vase (see storage.ts). Nothing leaves the computer.

import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Amounts } from "./Amounts";
import { clockText } from "./day";
import { petalShades, type FeelingId } from "./feelings";
import {
  allPages,
  autoArrange,
  herbariumNotes,
  hourCounts,
  linesOf,
  searchNotes,
  toRow,
  type DayPage,
  type HerbNote,
  type Hit,
  type WeekPage,
} from "./herbariumPages";
import { paintPressed } from "./pressed";
import { seasonFor } from "./seasons";
import { stemsForDay, type HourCount } from "./stems";
import { loadVaseLog, type VaseLog } from "./storage";
import type { Theme } from "./pixel";
import { buildPressed } from "./vaseScene";

const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
const currentTheme = (): Theme => (darkQuery.matches ? "dark" : "light");

const dateText = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
const shortDate = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

// The pressed arrangement of one day (the saved one, or a gentle one if that day was never arranged by hand).
function layerFor(page: DayPage, counts: HourCount[], log: VaseLog, theme: Theme): string[] {
  const stems = stemsForDay(page.notes.map(toRow), counts, seasonFor(page.date));
  const placed = autoArrange(stems, log[page.key] ?? {});
  return buildPressed(stems.filter((s) => placed[s.id]), placed, theme);
}

function Pressed({ layer, cell, theme }: { layer: string[]; cell: number; theme: Theme }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) paintPressed(canvas.current, layer, cell, theme);
  }, [layer, cell, theme]);
  return <canvas ref={canvas} className="herb-canvas" />;
}

function Dot({ feeling, theme }: { feeling: string; theme: Theme }) {
  const shades = petalShades(feeling as FeelingId, theme);
  return <span className="herb-dot" style={{ background: shades ? shades.D : "transparent" }} title={feeling || "no feeling chosen"} />;
}

// One meeting, labelled with its name and its sorted notes.
function Stem({ note, theme }: { note: HerbNote; theme: Theme }) {
  const lines = linesOf(note);
  return (
    <li className="herb-stem">
      <div className="herb-stem-head">
        <Dot feeling={note.feeling} theme={theme} />
        <span className="herb-time">{clockText(new Date(note.startedMs))}</span>
        <span className="herb-name">{note.name.trim() || "Meeting"}</span>
      </div>
      {note.status !== "saved" ? (
        <p className="herb-quiet">No note was written.</p>
      ) : lines.length > 0 ? (
        lines.map((l, i) => (
          <p key={i} className="herb-line">
            <span className="herb-drawer">{l.drawer}</span> <Amounts text={l.text} />
          </p>
        ))
      ) : (
        <p className="herb-line herb-quiet">{note.body}</p>
      )}
    </li>
  );
}

function DayPageView({ page, counts, log, theme }: { page: DayPage; counts: HourCount[]; log: VaseLog; theme: Theme }) {
  const season = seasonFor(page.date);
  const layer = useMemo(() => layerFor(page, counts, log, theme), [page, counts, log, theme]);
  return (
    <section className="herb-page">
      <header className="herb-page-head">
        <h2>{dateText(page.date)}</h2>
        <p>
          <span className="herb-ja">{season.shownAs ?? season.ja}</span> <span className="herb-en">{season.en}</span>
        </p>
      </header>
      <div className="herb-arrangement">
        <Pressed layer={layer} cell={5} theme={theme} />
      </div>
      <ul className="herb-stems">
        {page.notes.map((n) => (
          <Stem key={n.id} note={n} theme={theme} />
        ))}
      </ul>
    </section>
  );
}

function WeekPageView({ week, counts, log, theme }: { week: WeekPage; counts: HourCount[]; log: VaseLog; theme: Theme }) {
  const all = week.days.flatMap((d) => d.notes);
  const lines = (key: "decided" | "todo") =>
    week.days.flatMap((d) => d.notes.flatMap((n) => linesOf(n).filter((l) => l.key === key).map((l) => ({ day: d.date, text: l.text }))));
  const decided = lines("decided");
  const todo = lines("todo");
  return (
    <section className="herb-page herb-week">
      <header className="herb-page-head">
        <h2>The week of {week.monday.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}</h2>
        <p className="herb-en">
          {all.length === 1 ? "1 meeting" : `${all.length} meetings`} on {week.days.length === 1 ? "1 day" : `${week.days.length} days`}
        </p>
      </header>
      <div className="herb-week-days">
        {week.days.map((d) => (
          <figure key={d.key} className="herb-week-day">
            <Pressed layer={layerFor(d, counts, log, theme)} cell={2} theme={theme} />
            <figcaption>{d.date.toLocaleDateString("en-GB", { weekday: "short" })}</figcaption>
          </figure>
        ))}
      </div>
      {decided.length > 0 && (
        <>
          <h3>Decided</h3>
          <ul className="herb-week-lines">
            {decided.map((l, i) => (
              <li key={i}>
                <span className="herb-drawer">{l.day.toLocaleDateString("en-GB", { weekday: "short" })}</span> <Amounts text={l.text} />
              </li>
            ))}
          </ul>
        </>
      )}
      {todo.length > 0 && (
        <>
          <h3>To do</h3>
          <ul className="herb-week-lines">
            {todo.map((l, i) => (
              <li key={i}>
                <span className="herb-drawer">{l.day.toLocaleDateString("en-GB", { weekday: "short" })}</span> <Amounts text={l.text} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function HitView({ hit, theme }: { hit: Hit; theme: Theme }) {
  const n = hit.note;
  return (
    <li className="herb-hit">
      <div className="herb-stem-head">
        <Dot feeling={n.feeling} theme={theme} />
        <span className="herb-time">{shortDate(new Date(n.endedMs))}</span>
        <span className="herb-name">{n.name.trim() || "Meeting"}</span>
      </div>
      {n.people.length > 0 && <p className="herb-quiet">with {n.people.join(", ")}</p>}
      {hit.lines.map((l, i) => (
        <p key={i} className="herb-line">
          <span className="herb-drawer">{l.drawer}</span> <Amounts text={l.text} />
        </p>
      ))}
      {hit.snippet && (
        <p className="herb-line herb-quiet">
          <Amounts text={hit.snippet} />
        </p>
      )}
    </li>
  );
}

export default function Herbarium() {
  const [notes, setNotes] = useState<HerbNote[] | null>(null);
  const [log, setLog] = useState<VaseLog>({});
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<Theme>(currentTheme());

  async function load() {
    const [all, saved] = await Promise.all([herbariumNotes(), loadVaseLog()]);
    setNotes(all);
    setLog(saved);
  }

  useEffect(() => {
    load();
    // a search can arrive with the window (the "last time" note on a bud), or while it is already open
    invoke<string | null>("herbarium_take_search").then((q) => q && setQuery(q));
    const heard = listen<string | null>("herbarium-search", (e) => {
      setQuery(e.payload ?? "");
      load();
    });
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    const onTheme = () => setTheme(currentTheme());
    darkQuery.addEventListener("change", onTheme);
    return () => {
      heard.then((stop) => stop());
      window.removeEventListener("focus", onFocus);
      darkQuery.removeEventListener("change", onTheme);
    };
  }, []);

  const counts = useMemo(() => hourCounts(notes ?? []), [notes]);
  const pages = useMemo(() => allPages(notes ?? [], new Date()), [notes]);
  const hits = useMemo(() => (notes && query.trim() ? searchNotes(notes, query) : []), [notes, query]);
  const searching = query.trim().length > 0;

  return (
    <div className={`herb ${theme}`}>
      <div className="herb-top">
        <h1>Herbarium</h1>
        <div className="herb-search">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Search: a person, a word, or a drawer like "To do"'
            aria-label="Search your notes"
            spellCheck={false}
          />
          {searching && (
            <button className="evening-link" onClick={() => setQuery("")}>
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="herb-list">
        {notes === null && <p className="herb-quiet">...</p>}

        {notes !== null && searching && (
          <>
            <p className="herb-quiet">{hits.length === 0 ? "Nothing found." : hits.length === 1 ? "1 note found." : `${hits.length} notes found.`}</p>
            <ul className="herb-hits">
              {hits.map((h) => (
                <HitView key={h.note.id} hit={h} theme={theme} />
              ))}
            </ul>
          </>
        )}

        {notes !== null && !searching && pages.length === 0 && (
          <p className="herb-quiet">No pages yet. A page appears after your first meeting, and is pressed at the end of your day.</p>
        )}

        {notes !== null &&
          !searching &&
          pages.map((p) =>
            p.kind === "day" ? (
              <DayPageView key={`d${p.page.key}`} page={p.page} counts={counts} log={log} theme={theme} />
            ) : (
              <WeekPageView key={`w${p.week.key}`} week={p.week} counts={counts} log={log} theme={theme} />
            ),
          )}
      </div>
    </div>
  );
}
