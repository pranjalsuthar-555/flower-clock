// Vase.tsx: the vase window. A shallow bowl with a kenzan (a pin holder), and today's stems waiting in a tray.
//
// You pick a stem up by its flower and let go where you want it. Its foot settles on a pin of the kenzan.
// Three faint guides show the lines of ikebana (shin, soe, hikae). Nothing is scored and nothing is wrong:
// a flower let go anywhere stays there, and a flower let go over the tray goes back to wait.
//
// While you arrange, the room slows down: a soft light around the bowl breathes 4 seconds in and 6 seconds out.
// The room follows the hour, the Japanese micro-season and the sunset glow. Each day's arrangement is kept
// (see storage.ts), ready for the herbarium that comes next.

import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { PALETTES, STITCH_EDGE, STITCH_LINE, type Theme } from "./pixel";
import { dayKey } from "./day";
import { glowPalette, glowStrength, sunsetFor } from "./sun";
import { DEFAULT_PROFILE } from "./profile";
import { seasonFor } from "./seasons";
import { loadProfile, loadVase, saveVase } from "./storage";
import { periodAt, quarterOf, stemsForDay, type HourCount, type StemRow, type StemView } from "./stems";
import {
  DRIFT_MS,
  GUIDES,
  TRAY_TOP,
  VASE_CELL_CSS_PX,
  VASE_H,
  VASE_W,
  breathAt,
  clampHead,
  guidesFilled,
  plant,
  traySlot,
  type Placed,
} from "./vaseShape";
import { buildScene, type Scene } from "./vaseScene";

const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
const currentTheme = (): Theme => (darkQuery.matches ? "dark" : "light");

interface Held {
  id: string;
  x: number; // where the head is (squares, may be between squares while dragging)
  y: number;
  dx: number; // how far the head was from the mouse when picked up, so it does not jump
  dy: number;
}

// Paint a scene on the canvas: whole device pixels per square, a stitch on every square, no smoothing.
function paintScene(canvas: HTMLCanvasElement, scene: Scene, theme: Theme, glow: number) {
  const ratio = window.devicePixelRatio || 1;
  const cell = Math.max(2, Math.floor(VASE_CELL_CSS_PX * ratio));
  const width = cell * VASE_W;
  const height = cell * VASE_H;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = `${width / ratio}px`;
    canvas.style.height = `${height / ratio}px`;
  }
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, width, height);
  const palette = glowPalette(PALETTES[theme], glow);
  const colour = (c: string) => (c.startsWith("#") ? c : palette[c]);
  const line = Math.max(1, Math.round(ratio));

  const stitched = (layer: string[]) => {
    for (let y = 0; y < VASE_H; y++) {
      for (let x = 0; x < VASE_W; x++) {
        const c = layer[y * VASE_W + x];
        if (c === ".") continue;
        ctx.fillStyle = colour(c);
        ctx.fillRect(x * cell, y * cell, cell, cell);
        ctx.fillStyle = STITCH_EDGE;
        ctx.fillRect(x * cell, y * cell, cell - line, line);
        ctx.fillRect(x * cell, y * cell, line, cell - line);
        ctx.fillStyle = STITCH_LINE[theme];
        ctx.fillRect(x * cell + cell - line, y * cell, line, cell);
        ctx.fillRect(x * cell, y * cell + cell - line, cell, line);
      }
    }
  };

  stitched(scene.back);
  for (const o of scene.overlay) {
    ctx.globalAlpha = o.a;
    ctx.fillStyle = colour(o.c);
    ctx.fillRect(o.x * cell, o.y * cell, cell, cell);
  }
  ctx.globalAlpha = 1;
  stitched(scene.front);
}

export default function Vase() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const startedAt = useRef(Date.now());
  const [rows, setRows] = useState<StemRow[]>([]);
  const [counts, setCounts] = useState<HourCount[]>([]);
  const [placed, setPlaced] = useState<Record<string, Placed>>({});
  const [held, setHeld] = useState<Held | null>(null);
  const [city, setCity] = useState(DEFAULT_PROFILE.city);
  const [theme, setTheme] = useState<Theme>(currentTheme());
  const [now, setNow] = useState(new Date());
  const [loaded, setLoaded] = useState(false);
  const holding = useRef(false);

  const today = dayKey(new Date());
  const season = useMemo(() => seasonFor(now), [now]);
  const stems: StemView[] = useMemo(() => stemsForDay(rows, counts, season), [rows, counts, season]);

  // ---- the meetings that ended today (and how often each kind of stem has been used)
  async function loadStems() {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const data = await invoke<{ stems: StemRow[]; hourCounts: HourCount[] }>("vase_stems", {
      fromMs: from.getTime(),
      toMs: from.getTime() + 24 * 3600 * 1000,
    });
    setRows(data.stems);
    setCounts(data.hourCounts);
  }

  useEffect(() => {
    (async () => {
      const [profile, saved] = await Promise.all([loadProfile(), loadVase(today)]);
      setCity(profile.city);
      setPlaced(saved);
      await loadStems();
      setLoaded(true);
    })();
    const more = window.setInterval(() => {
      if (!holding.current) loadStems(); // a meeting may have ended while the vase is open
    }, 20_000);
    const tick = window.setInterval(() => setNow(new Date()), 250);
    const onTheme = () => setTheme(currentTheme());
    darkQuery.addEventListener("change", onTheme);
    return () => {
      window.clearInterval(more);
      window.clearInterval(tick);
      darkQuery.removeEventListener("change", onTheme);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- the room
  const sunset = useMemo(() => sunsetFor(city, now), [city, now]);
  const period = periodAt(now, sunset);
  const glow = period === "sunset" ? (sunset ? Math.max(0.35, glowStrength(now.getHours() * 60 + now.getMinutes(), sunset)) : 0.6) : 0;
  const elapsed = now.getTime() - startedAt.current;
  const breath = breathAt(elapsed);

  const scene = useMemo(
    () =>
      buildScene({
        stems,
        placed,
        held: held ? { id: held.id, x: held.x, y: held.y } : null,
        theme,
        period,
        quarter: quarterOf(season),
        breath: breath.level,
        drift: Math.floor(elapsed / DRIFT_MS),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stems, placed, held, theme, period, season, breath.level, Math.floor(elapsed / DRIFT_MS)],
  );

  useEffect(() => {
    if (canvas.current) paintScene(canvas.current, scene, theme, glow);
  }, [scene, theme, glow]);

  // ---- picking up and letting go
  function squareAt(e: React.PointerEvent): { x: number; y: number } {
    const box = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * VASE_W, y: ((e.clientY - box.top) / box.height) * VASE_H };
  }

  // The middle of a stem's head: where it is planted, or its place in the tray.
  function headOf(s: StemView, slot: number): { x: number; y: number } {
    const p = placed[s.id];
    return p ? { x: p.hx, y: p.hy } : traySlot(slot);
  }

  function stemAt(x: number, y: number): { s: StemView; at: { x: number; y: number } } | null {
    let best: { s: StemView; at: { x: number; y: number }; d: number } | null = null;
    stems.forEach((s, slot) => {
      const at = headOf(s, slot);
      const d = Math.max(Math.abs(x - at.x), Math.abs(y - at.y));
      if (d <= 5 && (!best || d <= best.d)) best = { s, at, d };
    });
    return best;
  }

  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    const p = squareAt(e);
    const hit = stemAt(p.x, p.y);
    if (!hit) return;
    canvas.current!.setPointerCapture(e.pointerId);
    holding.current = true;
    setHeld({ id: hit.s.id, x: hit.at.x, y: hit.at.y, dx: hit.at.x - p.x, dy: hit.at.y - p.y });
  }

  function onPointerMove(e: React.PointerEvent) {
    const p = squareAt(e);
    if (!held) {
      if (canvas.current) canvas.current.style.cursor = stemAt(p.x, p.y) ? "grab" : "default";
      return;
    }
    setHeld({ ...held, x: p.x + held.dx, y: p.y + held.dy });
  }

  function letGo() {
    if (!held) return;
    const next = { ...placed };
    if (held.y >= TRAY_TOP) {
      delete next[held.id]; // over the tray: back to waiting
    } else {
      const taken = Object.entries(placed)
        .filter(([id]) => id !== held.id && stems.some((s) => s.id === id))
        .map(([, p]) => p.pin);
      next[held.id] = plant(held.x, held.y, taken);
    }
    holding.current = false;
    setHeld(null);
    setPlaced(next);
    if (loaded) saveVase(today, next);
  }

  function startAgain() {
    setPlaced({});
    saveVase(today, {});
  }

  // ---- the words
  const heads = stems.flatMap((s) => (placed[s.id] && s.id !== held?.id ? [{ x: placed[s.id].hx, y: placed[s.id].hy }] : []));
  if (held && held.y < TRAY_TOP) heads.push(clampHead(held.x, held.y));
  const filled = guidesFilled(heads);
  const anyPlaced = Object.keys(placed).some((id) => stems.some((s) => s.id === id));
  const hint = anyPlaced ? "Take your time. Nothing here is wrong." : "Hold a flower by its head and set it on the kenzan.";
  const cue = breath.phase === "in" ? "breathe in" : "breathe out";

  return (
    <div className={`vase ${theme}`}>
      <div className="vase-head">
        <span className="vase-ja">{season.shownAs ?? season.ja}</span>
        <span className="vase-en">{season.en}</span>
      </div>

      <canvas
        ref={canvas}
        className="vase-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        style={{ touchAction: "none" }}
        aria-label="The vase: drag today's flowers onto the kenzan"
      />

      <p className="vase-cue" aria-hidden="true">
        <span key={breath.phase} className="vase-cue-word">{cue}</span>
      </p>

      <ul className="vase-guides">
        {GUIDES.map((g) => (
          <li key={g.id} className={filled[g.id] ? "vase-guide vase-guide-on" : "vase-guide"}>
            <b>{g.name}</b> {g.means}
          </li>
        ))}
      </ul>

      <p className="vase-hint">{loaded ? hint : "..."}</p>

      <div className="vase-row">
        <button className="evening-button" onClick={() => getCurrentWindow().close()}>
          Done
        </button>
        {anyPlaced && (
          <button className="evening-link" onClick={startAgain}>
            Start again
          </button>
        )}
        <span className="vase-seasonstem">The last flower in the tray is this season's own.</span>
      </div>
    </div>
  );
}
