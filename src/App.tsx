// App.tsx: draws the pixel lily on a canvas and plays the bloom.
//
// The bloom has three parts:
//   opening : 3 seconds, the lily goes from a bud to fully open, frame by frame
//   open    : 6 seconds, it stays open
//   closing : 4 seconds, it folds shut frame by frame, and in the last second
//             the squares disappear one by one (a "fade" that stays crisp)
// When it is finished the window hides itself. Clicking the flower folds it early.

import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { FRAME_COUNT, GRID, GRID_LINE, PALETTES, type Theme } from "./pixel";
import { FLOWERS, flowerForHour, type FlowerId } from "./flowers";

const OPEN_MS = 3000;
const HOLD_MS = 6000;
const CLOSE_MS = 4000;
const DISSOLVE_MS = 1000; // the last part of closing, when squares vanish
const DISSOLVE_STEPS = 8; // the fade happens in 8 jumps, never smoothly
const CELL_CSS_PX = 7; // each square is 7 screen pixels wide

type Phase = "idle" | "opening" | "open" | "closing";

interface Show {
  phase: Phase;
  startedAt: number; // when this phase began (ms)
  closeFrom: number; // the frame we were on when closing began
}

// Windows tells the page whether the desktop is in dark mode.
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
const currentTheme = (): Theme => (darkQuery.matches ? "dark" : "light");

// Every square gets its own fixed random number, used to decide when it vanishes.
function squareLuck(x: number, y: number): number {
  const h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663);
  return ((h >>> 0) % 1000) / 1000;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const show = useRef<Show>({ phase: "idle", startedAt: 0, closeFrom: 0 });
  const raf = useRef(0);
  const lastDrawn = useRef("");
  const flower = useRef<FlowerId>("lily"); // which flower is blooming now
  const [notice, setNotice] = useState(false); // is "Please sign in again" showing?
  const noticeTimer = useRef(0);

  // Paint one frame. `fade` goes from 0 (all squares) to 1 (no squares).
  function draw(frameIndex: number, fade: number) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    // whole device pixels per square, so every square has the same crisp size
    const cell = Math.max(2, Math.floor(CELL_CSS_PX * ratio));
    const size = cell * GRID;
    if (canvas.width !== size) {
      canvas.width = size;
      canvas.height = size;
      canvas.style.width = `${size / ratio}px`;
      canvas.style.height = `${size / ratio}px`;
    }
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = false; // no smoothing, ever
    ctx.clearRect(0, 0, size, size);

    const line = Math.max(1, Math.round(ratio)); // thickness of the chart lines
    const chart = FLOWERS[flower.current].frames[frameIndex];
    const theme = currentTheme();
    const colours = PALETTES[theme];
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const letter = chart[y][x];
        if (letter === "." || squareLuck(x, y) < fade) continue;
        ctx.fillStyle = colours[letter];
        ctx.fillRect(x * cell, y * cell, cell, cell);
        // the faint cross-stitch line along the right and bottom of each square
        ctx.fillStyle = GRID_LINE[theme];
        ctx.fillRect(x * cell + cell - line, y * cell, line, cell);
        ctx.fillRect(x * cell, y * cell + cell - line, cell, line);
      }
    }
  }

  // Runs on every screen refresh while the bloom is playing.
  function tick(now: number) {
    const s = show.current;
    const t = now - s.startedAt;
    const last = FRAME_COUNT - 1;
    let frame = 0;
    let fade = 0;

    if (s.phase === "opening") {
      frame = Math.min(last, Math.round((t / OPEN_MS) * last));
      if (t >= OPEN_MS) show.current = { ...s, phase: "open", startedAt: now };
    } else if (s.phase === "open") {
      frame = last;
      if (t >= HOLD_MS) startClosing(now);
    } else if (s.phase === "closing") {
      const p = Math.min(1, t / CLOSE_MS);
      frame = Math.round(s.closeFrom * (1 - p));
      const d = Math.max(0, (t - (CLOSE_MS - DISSOLVE_MS)) / DISSOLVE_MS);
      fade = Math.floor(Math.min(1, d) * DISSOLVE_STEPS) / DISSOLVE_STEPS;
      if (t >= CLOSE_MS) {
        finish();
        return;
      }
    } else {
      return;
    }

    // only repaint when something actually changed
    const key = `${frame}/${fade}/${currentTheme()}`;
    if (key !== lastDrawn.current) {
      lastDrawn.current = key;
      draw(frame, fade);
    }
    raf.current = requestAnimationFrame(tick);
  }

  function currentFrame(now: number): number {
    const s = show.current;
    const last = FRAME_COUNT - 1;
    if (s.phase === "opening") return Math.min(last, Math.round(((now - s.startedAt) / OPEN_MS) * last));
    return last;
  }

  function startClosing(now: number) {
    const from = currentFrame(now);
    show.current = { phase: "closing", startedAt: now, closeFrom: from };
  }

  // Everything is done: hide the window so it never blocks clicks underneath.
  function finish() {
    show.current = { phase: "idle", startedAt: 0, closeFrom: 0 };
    cancelAnimationFrame(raf.current);
    lastDrawn.current = "";
    canvasRef.current?.getContext("2d")?.clearRect(0, 0, 9999, 9999);
    invoke("hide_flower");
  }

  // Start (or restart) the bloom of one flower. The water lily is the default.
  async function bloom(which: FlowerId = "lily") {
    hideNotice();
    cancelAnimationFrame(raf.current);
    flower.current = which;
    lastDrawn.current = "";
    draw(0, 0); // paint the bud first, so the window never flashes empty
    await invoke("show_flower");
    show.current = { phase: "opening", startedAt: performance.now(), closeFrom: 0 };
    raf.current = requestAnimationFrame(tick);
  }

  // "Please sign in again": a small message in the corner, shown for 20 seconds.
  async function showNotice() {
    if (show.current.phase !== "idle") return; // never in the middle of a bloom
    setNotice(true);
    await invoke("show_flower");
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(hideNotice, 20000);
  }

  function hideNotice() {
    window.clearTimeout(noticeTimer.current);
    setNotice((was) => {
      if (was && show.current.phase === "idle") invoke("hide_flower");
      return false;
    });
  }

  function onNoticeClick() {
    invoke("open_settings"); // opens the Setup window so you can sign in
    hideNotice();
  }

  // Clicking the flower folds it shut early.
  function onFlowerClick() {
    const phase = show.current.phase;
    if (phase === "opening" || phase === "open") startClosing(performance.now());
  }

  useEffect(() => {
    // "Bloom now" in the tray menu sends this message from the Rust side.
    // The message may name a flower, for example { flower: "pimpernel" }.
    // From a meeting, the message names the hour it starts, and Linnaeus's flower of that hour blooms.
    const stopListening = listen<{ flower?: FlowerId; hour?: number } | null>("bloom", (event) => {
      const p = event.payload;
      bloom(p?.flower ?? (p?.hour !== undefined ? flowerForHour(p.hour) : "lily"));
    });
    // The Rust side says an account needs to sign in again.
    const stopNotices = listen("needs-signin", () => showNotice());
    bloom(); // the lily also blooms once when the app starts

    // If Windows switches between light and dark while the flower is showing,
    // repaint it in the new colours straight away.
    const onThemeChange = () => {
      lastDrawn.current = ""; // forces a repaint on the next screen refresh
    };
    darkQuery.addEventListener("change", onThemeChange);

    return () => {
      darkQuery.removeEventListener("change", onThemeChange);
      stopListening.then((stop) => stop());
      stopNotices.then((stop) => stop());
      cancelAnimationFrame(raf.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="stage">
      <canvas ref={canvasRef} onClick={onFlowerClick} />
      {notice && (
        <button className="notice" onClick={onNoticeClick}>
          Please sign in again
        </button>
      )}
    </div>
  );
}
