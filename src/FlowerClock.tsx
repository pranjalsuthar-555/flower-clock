// FlowerClock.tsx: the Flower clock window. Linnaeus planted a clock of flowers that each opened at their own hour;
// this ring does the same for the people you work with. Noon is at the top, midnight at the bottom, and the hours are YOUR time.
// Each person is a flower that is open in their working hours and closed at night. Hover one to read when it closes.
// Pick a time to see it for everyone, with any closed flower marked, and copy a line to paste in a chat.
// Time zones come from this computer (see zones.ts). Nothing is looked up online.

import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { CITIES } from "./cities";
import { GRID_LINE, PALETTES, STITCH_EDGE, STITCH_LINE, type Theme } from "./pixel";
import { loadProfile, loadWorld, EMPTY_WORLD, type World } from "./storage";
import {
  CENTRE, CLOSED_FLOWER, FLOWER_SIZE, OPEN_FLOWER, RING_GRID, TICK_R, flowerAt, layoutRing, pointAt, type Placed,
} from "./ring";
import { angleOf, clockIn, copyLine, homeZone, hoverLine, minuteOfDay, nextChange, openAt, pickedMoment, words, zoneCity, zoneForCity, type Person } from "./zones";

const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
const currentTheme = (): Theme => (darkQuery.matches ? "dark" : "light");
const CELL = 5; // css pixels per square

function paintRing(canvas: HTMLCanvasElement, items: Placed[], nowMs: number, shownMs: number, picked: boolean, home: string, theme: Theme, hovered: number | null) {
  const ratio = window.devicePixelRatio || 1;
  const cell = Math.max(2, Math.round(CELL * ratio));
  canvas.width = canvas.height = RING_GRID * cell;
  canvas.style.width = canvas.style.height = `${(RING_GRID * cell) / ratio}px`;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  const palette = PALETTES[theme];
  const line = Math.max(1, Math.round(cell / 8));

  // one square, with its cross-stitch lines
  const square = (gx: number, gy: number, colour: string) => {
    const px = Math.round(gx) * cell;
    const py = Math.round(gy) * cell;
    ctx.fillStyle = colour;
    ctx.fillRect(px, py, cell, cell);
    if (cell >= 4) {
      ctx.fillStyle = STITCH_EDGE;
      ctx.fillRect(px, py, cell - line, line);
      ctx.fillRect(px, py, line, cell - line);
      ctx.fillStyle = STITCH_LINE[theme];
      ctx.fillRect(px + cell - line, py, line, cell);
      ctx.fillRect(px, py + cell - line, cell, line);
    }
  };
  const block = (cx: number, cy: number, size: number, colour: string) => {
    const x0 = Math.round(cx - size / 2);
    const y0 = Math.round(cy - size / 2);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) square(x0 + x, y0 + y, colour);
  };

  // faint stitch grid behind the ring, so it reads as a chart
  ctx.fillStyle = GRID_LINE[theme];
  for (let i = 0; i <= RING_GRID; i += 8) {
    ctx.fillRect(i * cell, 0, line, RING_GRID * cell);
    ctx.fillRect(0, i * cell, RING_GRID * cell, line);
  }

  // working-hours arcs, one ring each, in each person's colour
  for (const it of items) {
    const length = (it.to - it.from + 1440) % 1440;
    for (let m = 0; m <= length; m += 4) {
      const p = pointAt(angleOf((it.from + m) % 1440), it.radius);
      block(p.x, p.y, 2, palette[it.colour]);
    }
  }

  // the 24 hour marks: noon in deep red, 6 / 18 / midnight bigger
  for (let h = 0; h < 24; h++) {
    const p = pointAt(angleOf(h * 60), TICK_R);
    const big = h % 6 === 0;
    block(p.x, p.y, big ? 3 : 2, h === 12 ? palette.R : palette.N);
  }

  // the hands: now in navy, the picked time in deep red
  const hand = (ms: number, colour: string, length: number) => {
    const angle = angleOf(minuteOfDay(ms, home));
    for (let r = 3; r <= length; r += 1) {
      const p = pointAt(angle, r);
      square(p.x, p.y, colour);
    }
  };
  hand(nowMs, palette.N, 22);
  if (picked) hand(shownMs, palette.R, 25);
  block(CENTRE, CENTRE, 3, palette.C);

  // the flowers
  for (const it of items) {
    const chart = it.open ? OPEN_FLOWER : CLOSED_FLOWER;
    const x0 = Math.round(it.x - FLOWER_SIZE / 2);
    const y0 = Math.round(it.y - FLOWER_SIZE / 2);
    if (hovered === it.index) block(it.x, it.y, FLOWER_SIZE + 2, palette.P);
    chart.forEach((row, y) =>
      [...row].forEach((letter, x) => {
        if (letter === ".") return;
        square(x0 + x, y0 + y, letter === "p" ? palette[it.colour] : palette[letter]);
      }),
    );
  }
}

export default function FlowerClock() {
  const [theme, setTheme] = useState<Theme>(currentTheme());
  const [world, setWorld] = useState<World>(EMPTY_WORLD);
  const [homeName, setHomeName] = useState("");
  const [now, setNow] = useState(Date.now());
  const [pick, setPick] = useState(""); //  "HH:MM" on your clock, or "" for now
  const [hover, setHover] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const home = useMemo(homeZone, []);

  useEffect(() => {
    const onTheme = () => setTheme(currentTheme());
    darkQuery.addEventListener("change", onTheme);
    return () => darkQuery.removeEventListener("change", onTheme);
  }, []);

  useEffect(() => {
    const read = () => {
      loadWorld().then(setWorld);
      loadProfile().then((p) => {
        // the country name only if the chosen city is really on this computer's clock (else the zone's city is used)
        const city = CITIES.find((c) => c.id === p.city);
        const zone = city ? zoneForCity(city.name) : null;
        const same = zone !== null && minuteOfDay(Date.now(), zone) === minuteOfDay(Date.now(), homeZone());
        setHomeName(same && city ? city.country : "");
      });
    };
    read();
    const heard = [listen("world-changed", read), listen("profile-changed", read)];
    window.addEventListener("focus", read);
    return () => {
      window.removeEventListener("focus", read);
      heard.forEach((h) => void h.then((off) => off()));
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const people = world.people.filter((p) => p.zone);
  const picked = pick !== "";
  const shown = (picked && pickedMoment(pick, now, home)) || now;
  const items = useMemo(() => layoutRing(people, shown, home), [world, shown, home]); // eslint-disable-line react-hooks/exhaustive-deps
  const label = homeName || zoneCity(home);

  useEffect(() => {
    if (canvas.current) paintRing(canvas.current, items, now, shown, picked, home, theme, hover);
  }, [items, now, shown, picked, home, theme, hover]);

  function onMove(e: React.MouseEvent<HTMLCanvasElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const gx = ((e.clientX - box.left) / box.width) * RING_GRID;
    const gy = ((e.clientY - box.top) / box.height) * RING_GRID;
    setHover(flowerAt(items, gx, gy)?.index ?? null);
  }

  async function copy() {
    const text = copyLine(shown, home, label, people);
    // the plain way first (it works at once from a click), the browser's clipboard as a second try
    const box = document.createElement("textarea");
    box.value = text;
    document.body.appendChild(box);
    box.select();
    const done = document.execCommand("copy");
    box.remove();
    if (!done) await navigator.clipboard.writeText(text);
    setNote(`Copied: ${text}`);
  }

  const hovered: Person | undefined = hover === null ? undefined : people[hover];
  const status = (p: Person) => {
    const open = openAt(p, shown);
    const change = nextChange(p, shown);
    return { open, text: open ? `closes at ${clockIn(change.at, home)}` : `opens at ${clockIn(change.at, home)}` };
  };

  return (
    <main className={`fc ${theme}`}>
      <h1>Flower clock</h1>
      <p className="fc-quiet">
        Noon is at the top. The hours are your time: {label}, {words(minuteOfDay(now, home))} now.
      </p>

      <div className="fc-ring">
        <canvas ref={canvas} onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
      </div>
      <p className="fc-line" aria-live="polite">
        {hovered ? hoverLine(hovered, shown, home, picked) : people.length > 0 ? "Hover a flower to see when it closes." : ""}
      </p>

      {people.length === 0 ? (
        <p className="fc-empty">
          No one is here yet. Add up to 5 people with a name and a city in Settings.{" "}
          <button className="fc-button" onClick={() => invoke("open_settings")}>
            Open Settings
          </button>
        </p>
      ) : (
        <>
          <div className="fc-pick">
            <label>
              <span>Pick a time (your time)</span>
              <input type="time" value={pick} onChange={(e) => (setPick(e.target.value), setNote(""))} />
            </label>
            <button className="fc-button" onClick={() => (setPick(""), setNote(""))} disabled={!picked}>
              Now
            </button>
            <button className="fc-button" onClick={copy}>
              Copy line
            </button>
          </div>
          {note && <p className="fc-quiet">{note}</p>}

          <ul className="fc-people">
            {people.map((p, i) => {
              const s = status(p);
              return (
                <li key={i} className={s.open ? "" : "fc-closed"} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                  <span className={`fc-swatch c-${items[i]?.colour}`} aria-hidden="true" />
                  <span className="fc-who">
                    {p.name || p.city}
                    {p.name && p.city ? `, ${p.city}` : ""}
                  </span>
                  <span className="fc-time">{clockIn(shown, p.zone)}</span>
                  <span className="fc-state">{s.open ? "open" : "closed"}</span>
                  <span className="fc-quiet fc-when">{s.text} your time</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </main>
  );
}
