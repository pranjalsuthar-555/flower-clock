// App.tsx: the flower window. It shows ONE flower at a time and decides which one.
//
// The day, in order (times come from Settings):
//   before the start time : nothing on screen
//   at the start time     : the flower of that hour opens (3 seconds)
//   during the workday    : it stays on screen; its petals show how much of the day is left
//   at the end time       : the flower of that hour slowly closes (about 8 seconds)
//   then                  : the evening card asks two small questions and offers one idea
//   after that            : the flower stays closed and a little dim, with no sound
//
// On top of all that, a "bloom" can happen at any time (a meeting 10 minutes away, or
// "Bloom now" in the tray): the meeting's flower opens for 13 seconds, then the day's
// flower comes back. Clicking a bloom folds it early.

import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { FRAME_COUNT, GRID, PALETTES, STITCH_EDGE, STITCH_LINE, type Theme } from "./pixel";
import { FLOWERS, flowerForHour, type FlowerId } from "./flowers";
import { closingFlower, openingFlower, type Profile, DEFAULT_PROFILE, WIDGET_SIZES, type WidgetSize } from "./profile";
import { SPRITE_PETALS, hasSprites, loadSprites, spriteGrid, stageFor } from "./sprites";
import { DIM_ALPHA, clockText, dayKey, phaseAt, plainTime, remainingFraction, workFrame } from "./day";
import { Amounts } from "./Amounts";
import { cardToPng, renderCard, renderShare } from "./card";
import { HOLD_MS as BUD_HOLD_MS, budFrame, zoneLabel } from "./bud";
import { glowPalette, todaysGlow } from "./sun";
import { ARRANGE_IDEA_ID, EMPTY_FEEDBACK, dislikeIdea, type Feedback } from "./ideas";
import { loadDay, loadFeedback, loadProfile, loadVase, saveDay, saveFeedback, saveVase, type DayRecord } from "./storage";
import Evening from "./Evening";
import NoteBox from "./NoteBox";
import { petalShades, type FeelingId } from "./feelings";
import { nextWaiting, type Waiting } from "./notes";
import { IN_A_ROW, meetingsInARow, stemsForDay, type HourCount, type StemRow } from "./stems";
import { autoArrange, herbariumNotes, lastTimeLines, type LastTime } from "./herbariumPages";
import { buildPressed } from "./vaseScene";
import { seasonFor } from "./seasons";

// ---- timings
const OPEN_MS = 3000; //     a bloom opens
const HOLD_MS = 6000; //     a bloom stays open
const CLOSE_MS = 4000; //    a bloom closes
const DISSOLVE_MS = 1000; // the last part of any closing, when squares vanish
const DISSOLVE_STEPS = 8; // the fade happens in 8 jumps, never smoothly
const WAKE_MS = 3000; //     the day's flower opens at the start time
const DAY_CLOSE_MS = 9000; // the day's flower closes: 1s to change flower, then 8s closing

// ---- window sizes (in screen points). The flower itself is Small 280, Medium 360 or Large 440 (set in Settings);
// the evening card and the note box make the window taller, and it grows upwards from the bottom-right corner.
const flowerPx = (size: WidgetSize) => WIDGET_SIZES[size].px;
const restBox = (size: WidgetSize) => ({ width: flowerPx(size), height: flowerPx(size) });
const cardBox = (size: WidgetSize) => ({ width: Math.max(340, flowerPx(size)), height: flowerPx(size) + 324 });
const noteBox = (size: WidgetSize) => ({ width: Math.max(320, flowerPx(size) + 16), height: flowerPx(size) + 364 }); // the flower on top, the note box under it
// a bud with the small "their time" line under it, and/or a "last time" note under that
const budBox = (size: WidgetSize, label: boolean, last: boolean) => ({
  width: flowerPx(size),
  height: flowerPx(size) + (label ? 32 : 0) + (last ? 104 : 0),
});

// "#a1b2c3" -> [161, 178, 195]
const hexToRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// A meeting 10 minutes away, as the calendar reader reports it.
interface BudInfo {
  hour: number; //          the hour the meeting starts (picks the flower)
  startMs: number; //       when it starts (milliseconds since 1970)
  tz?: string | null; //    the time zone it was made in, like "Europe/Berlin"
  count?: number; //        how many meetings this bud stands for
  people?: string[]; //     the other guests of the first meeting
}

// What to paint right now.
interface Sample {
  flower: FlowerId;
  frame: number;
  fade: number; //  0 = every square, 1 = none (squares vanish in steps)
  alpha: number; // 1 = normal, lower = dimmed
  glow: number; //  0 = none, 1 = full sunset glow
  tint?: FeelingId | null; // the petal colours of a feeling chosen in the note box
}

// A short animation. `sample` says what to paint t milliseconds in; it returns null at the end.
interface Anim {
  startedAt: number;
  sample: (t: number) => Sample | null;
  done: () => void;
  slow?: (t: number) => boolean; // true = only look once a second (a bud grows over minutes)
}

// What the flower is doing at the moment (apart from a bloom, which sits on top).
type Mode = "hidden" | "work" | "closing" | "after";

// Windows tells the page whether the desktop is in dark mode.
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
const currentTheme = (): Theme => (darkQuery.matches ? "dark" : "light");

// Every square gets its own fixed random number, used to decide when it vanishes.
function squareLuck(x: number, y: number): number {
  const h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663);
  return ((h >>> 0) % 1000) / 1000;
}

// The fade at the end of a closing, in 8 jumps. `intoClosing` = ms since the closing began.
function dissolve(intoClosing: number, closeMs: number): number {
  const d = Math.max(0, (intoClosing - (closeMs - DISSOLVE_MS)) / DISSOLVE_MS);
  return Math.floor(Math.min(1, d) * DISSOLVE_STEPS) / DISSOLVE_STEPS;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // ---- things the animation and the clock share (refs, so every handler sees the latest)
  const anim = useRef<Anim | null>(null);
  const raf = useRef(0);
  const lastDrawn = useRef("");
  const mode = useRef<Mode>("hidden");
  const profile = useRef<Profile>(DEFAULT_PROFILE);
  const feedback = useRef<Feedback>(EMPTY_FEEDBACK);
  const cardOpen = useRef(false);
  const bloomActive = useRef(false);
  const foldAt = useRef<number | null>(null); // ms into a bloom when it was clicked shut
  const pendingBloom = useRef<FlowerId | null>(null); // a bloom that arrived during another animation
  const pendingBud = useRef<BudInfo | null>(null); //   a bud that arrived during another animation
  const slowTimer = useRef(0);
  const activeBud = useRef<BudInfo | null>(null); //     the bud that is growing right now
  const noteQueue = useRef<Waiting[]>([]); //           boxes waiting for their turn
  const noteRef = useRef<Waiting | null>(null); //      the box that is open
  const feelingRef = useRef<FeelingId | null>(null);
  const [note, setNote] = useState<Waiting | null>(null);
  const [feeling, setFeelingState] = useState<FeelingId | null>(null);
  const [budLabel, setBudLabel] = useState<string | null>(null); // "6:00 AM Berlin" under the bud
  const [lastTime, setLastTime] = useState<LastTime | null>(null); // "last time with Lena" under the bud
  const lastTimeBox = useRef<HTMLButtonElement>(null);

  const [evening, setEvening] = useState(false); // is the evening card showing?
  const [notice, setNotice] = useState(false); //   is "Please sign in again" showing?
  const noticeRef = useRef(false);
  const noticeTimer = useRef(0);

  // ------------------------------------------------------------ painting
  function draw(s: Sample) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const width = flowerPx(profile.current.size);
    const sprite = hasSprites(s.flower) ? spriteGrid(s.flower, stageFor(s.flower, s.frame), profile.current.size, ratio) : null;
    // whole device pixels per square, so every square has the same crisp size
    const squares = sprite ? sprite.width : GRID;
    const cell = Math.max(sprite ? 1 : 2, Math.floor((width * ratio) / squares));
    const size = cell * squares;
    if (canvas.width !== size) {
      canvas.width = size;
      canvas.height = size;
      canvas.style.width = `${size / ratio}px`;
      canvas.style.height = `${size / ratio}px`;
    }
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = false; // no smoothing, ever
    ctx.clearRect(0, 0, size, size);
    ctx.globalAlpha = s.alpha;

    if (sprite) {
      // a picture: one pixel of the grid is one square. Squares can vanish (the closing) and petals can take a feeling's shades.
      const work = document.createElement("canvas");
      work.width = work.height = sprite.width;
      const wctx = work.getContext("2d", { willReadFrequently: true })!;
      wctx.drawImage(sprite, 0, 0);
      const shades = petalShades(s.tint, "light");
      if (shades) {
        const data = wctx.getImageData(0, 0, work.width, work.height);
        const swaps = (["P", "S", "D"] as const).map((k) => ({ from: SPRITE_PETALS[k], to: hexToRgb(shades[k]) }));
        for (let i = 0; i < data.data.length; i += 4) {
          for (const w of swaps) {
            if (data.data[i] === w.from[0] && data.data[i + 1] === w.from[1] && data.data[i + 2] === w.from[2]) {
              data.data[i] = w.to[0];
              data.data[i + 1] = w.to[1];
              data.data[i + 2] = w.to[2];
              break;
            }
          }
        }
        wctx.putImageData(data, 0, 0);
      }
      if (s.fade > 0) {
        for (let y = 0; y < work.height; y++) {
          for (let x = 0; x < work.width; x++) if (squareLuck(x, y) < s.fade) wctx.clearRect(x, y, 1, 1);
        }
      }
      ctx.drawImage(work, 0, 0, size, size);
      return;
    }

    const line = Math.max(1, Math.round(ratio)); // thickness of the chart lines
    const chart = FLOWERS[s.flower].frames[s.frame];
    const theme = currentTheme();
    const shades = petalShades(s.tint, theme);
    const colours: Record<string, string> = { ...glowPalette(PALETTES[theme], s.glow), ...(shades ?? {}) };
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const letter = chart[y][x];
        if (letter === "." || squareLuck(x, y) < s.fade) continue;
        ctx.fillStyle = colours[letter];
        ctx.fillRect(x * cell, y * cell, cell, cell);
        // the stitch: a pale edge on the top and left, a dark gap on the right and bottom
        ctx.fillStyle = STITCH_EDGE;
        ctx.fillRect(x * cell, y * cell, cell - line, line);
        ctx.fillRect(x * cell, y * cell, line, cell - line);
        ctx.fillStyle = STITCH_LINE[theme];
        ctx.fillRect(x * cell + cell - line, y * cell, line, cell);
        ctx.fillRect(x * cell, y * cell + cell - line, cell, line);
      }
    }
  }

  // Paint only if something actually changed since last time.
  function paint(s: Sample) {
    const key = `${s.flower}/${s.frame}/${s.fade}/${s.alpha}/${s.glow.toFixed(2)}/${s.tint ?? ""}/${currentTheme()}/${profile.current.size}`;
    if (key === lastDrawn.current) return;
    lastDrawn.current = key;
    draw(s);
  }

  function clearCanvas() {
    lastDrawn.current = "";
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
  }

  // Today's sunset glow for the closing flower (0 if no city was chosen).
  const glowToday = () => todaysGlow(profile.current.city, profile.current.end, new Date());

  // What the flower looks like when it is just sitting there (no animation running).
  function staticSample(): Sample | null {
    const p = profile.current;
    const now = new Date();
    if (mode.current === "work") {
      return {
        flower: openingFlower(p.start),
        frame: workFrame(remainingFraction(now, p)),
        fade: 0,
        alpha: 1,
        glow: 0,
      };
    }
    if (mode.current === "after") {
      // closed, and a little dim once the evening card is gone, so it sits quietly
      return { flower: closingFlower(p.end), frame: 0, fade: 0, alpha: cardOpen.current ? 1 : DIM_ALPHA, glow: glowToday() };
    }
    return null;
  }

  // Put the window in the state that matches `mode` (show it, or hide it).
  async function applyBase() {
    const s = staticSample();
    if (!s) {
      clearCanvas();
      await invoke("hide_flower");
      return;
    }
    paint(s);
    // while the flower just sits there, clicks pass through it; the card and blooms catch clicks
    await invoke("set_clickthrough", { on: !cardOpen.current && !noticeRef.current });
    await invoke("show_flower");
  }

  // ------------------------------------------------------------ the animation loop
  function tick(now: number) {
    const a = anim.current;
    if (!a) return;
    const s = a.sample(now - a.startedAt);
    if (!s) {
      anim.current = null;
      a.done();
      return;
    }
    paint(s);
    if (a.slow?.(now - a.startedAt)) {
      slowTimer.current = window.setTimeout(() => tick(performance.now()), 1000);
    } else {
      raf.current = requestAnimationFrame(tick);
    }
  }

  function run(a: Anim) {
    cancelAnimationFrame(raf.current);
    window.clearTimeout(slowTimer.current);
    anim.current = a;
    raf.current = requestAnimationFrame(tick);
  }

  // Whenever an animation ends: play a waiting bloom, or go back to the day's flower.
  function afterAnimation() {
    if (noteQueue.current.length > 0 && !cardOpen.current) {
      openNote(noteQueue.current.shift()!);
      return;
    }
    if (pendingBud.current && !cardOpen.current) {
      const waiting = pendingBud.current;
      pendingBud.current = null;
      bud(waiting);
      return;
    }
    if (pendingBloom.current && !cardOpen.current) {
      const which = pendingBloom.current;
      pendingBloom.current = null;
      bloom(which);
      return;
    }
    pendingBloom.current = null;
    applyBase();
  }

  // ------------------------------------------------------------ a bloom (meeting or "Bloom now")
  async function bloom(which: FlowerId = "lily") {
    if (cardOpen.current) return; // never interrupt someone who is typing their evening answers
    if (anim.current) {
      pendingBloom.current = which; // wait for the animation that is running
      return;
    }
    hideNotice(false);
    bloomActive.current = true;
    foldAt.current = null;
    const last = FRAME_COUNT - 1;

    paint({ flower: which, frame: 0, fade: 0, alpha: 1, glow: 0 }); // the bud first, so the window never flashes empty
    await invoke("set_clickthrough", { on: false }); // a bloom can be clicked shut
    await invoke("show_flower");

    run({
      startedAt: performance.now(),
      sample: (t) => {
        // when does the closing begin? at the normal time, or sooner if it was clicked
        const closeStart = Math.min(OPEN_MS + HOLD_MS, foldAt.current ?? Infinity);
        const from = closeStart < OPEN_MS ? Math.round((closeStart / OPEN_MS) * last) : last;
        if (t < closeStart) {
          const frame = t < OPEN_MS ? Math.min(last, Math.round((t / OPEN_MS) * last)) : last;
          return { flower: which, frame, fade: 0, alpha: 1, glow: 0 };
        }
        const into = t - closeStart;
        if (into >= CLOSE_MS) return null;
        return {
          flower: which,
          frame: Math.round(from * (1 - into / CLOSE_MS)),
          fade: dissolve(into, CLOSE_MS),
          alpha: 1,
          glow: 0,
        };
      },
      done: () => {
        bloomActive.current = false;
        afterAnimation();
      },
    });
  }

  // ------------------------------------------------------------ a bud (a meeting 10 minutes away)
  // The bud is the closed first frame of that hour's flower. It grows one frame at a time by the
  // real clock, opens fully at the start, stays open a moment, then folds. Clicks pass through it,
  // because it sits on the screen for ten minutes.
  async function bud(info: BudInfo) {
    const closeAt = info.startMs + BUD_HOLD_MS;
    if (Date.now() >= closeAt) return; // that meeting is already over
    if (cardOpen.current) {
      pendingBud.current = info; // someone is typing: the bud begins when the box or card is done
      return;
    }
    if (anim.current) {
      pendingBud.current = info; // wait for the animation that is running
      return;
    }
    hideNotice(false);
    bloomActive.current = false;
    const flower = flowerForHour(info.hour);
    const label = zoneLabel(info.startMs, info.tz, Intl.DateTimeFormat().resolvedOptions().timeZone);
    const last = FRAME_COUNT - 1;
    // someone you have met before: the newest Decided and To do lines from your notes with them
    let before: LastTime | null = null;
    try {
      before = lastTimeLines(await herbariumNotes(), info.people ?? []);
    } catch {
      before = null; // it is a bonus: the bud grows without it
    }

    activeBud.current = info;
    setBudLabel(label);
    setLastTime(before);
    if (label || before) await invoke("resize_flower", budBox(profile.current.size, !!label, !!before));
    paint({ flower, frame: budFrame(info.startMs - Date.now()), fade: 0, alpha: 1, glow: 0 });
    await invoke("set_clickthrough", { on: true });
    await invoke("show_flower");

    run({
      startedAt: performance.now(),
      slow: () => Date.now() < closeAt - 1000, // fast again for the last second, then the fold
      sample: () => {
        const now = Date.now();
        if (now < closeAt) return { flower, frame: budFrame(info.startMs - now), fade: 0, alpha: 1, glow: 0 };
        const into = now - closeAt;
        if (into >= CLOSE_MS) return null;
        return { flower, frame: Math.round(last * (1 - into / CLOSE_MS)), fade: dissolve(into, CLOSE_MS), alpha: 1, glow: 0 };
      },
      done: async () => {
        activeBud.current = null;
        setBudLabel(null);
        setLastTime(null);
        if (label || before) await invoke("resize_flower", restBox(profile.current.size));
        afterAnimation();
      },
    });
  }

  // ------------------------------------------------------------ the note box (a meeting just ended)
  // The meeting's flower stands fully open at the top and the box rises under it. The petals take the
  // colour of the feeling chip. When the box is done, the flower folds away like any bloom.
  const noteFlower = (w: Waiting) => flowerForHour(w.hour);

  function paintNote(w: Waiting, tint: FeelingId | null) {
    paint({ flower: noteFlower(w), frame: FRAME_COUNT - 1, fade: 0, alpha: 1, glow: 0, tint });
  }

  async function openNote(w: Waiting) {
    // already showing it, or someone is typing something else: wait for the turn
    if (noteRef.current?.id === w.id) return;
    if (cardOpen.current || (anim.current && !activeBud.current && !bloomActive.current)) {
      if (!noteQueue.current.some((q) => q.id === w.id)) noteQueue.current.push(w);
      return;
    }
    // a bud or bloom is on screen: the box goes first, and the bud comes back afterwards if still due
    if (anim.current) {
      cancelAnimationFrame(raf.current);
      window.clearTimeout(slowTimer.current);
      anim.current = null;
      if (activeBud.current) pendingBud.current = activeBud.current;
      activeBud.current = null;
      bloomActive.current = false;
      pendingBloom.current = null;
    }
    hideNotice(false);
    cardOpen.current = true;
    noteRef.current = w;
    feelingRef.current = null;
    setFeelingState(null);
    setBudLabel(null);
    setLastTime(null);
    setNote(w);
    await invoke("resize_flower", noteBox(profile.current.size));
    paintNote(w, null);
    await invoke("set_clickthrough", { on: false });
    await invoke("show_flower");
  }

  function chooseFeeling(f: FeelingId | null) {
    feelingRef.current = f;
    setFeelingState(f);
    if (noteRef.current) paintNote(noteRef.current, f);
  }

  // The box goes away and the flower folds shut (4 seconds, the last one dissolving).
  async function closeNote(afterwards: "fold" | "evening") {
    const w = noteRef.current;
    const tint = feelingRef.current;
    noteRef.current = null;
    setNote(null);
    await invoke("set_typing", { on: false });
    if (afterwards === "evening") {
      // the last meeting of the day: its box goes straight on to the end-of-day questions
      setEvening(true);
      await invoke("resize_flower", cardBox(profile.current.size));
      await applyBase();
      return;
    }
    cardOpen.current = false;
    await invoke("resize_flower", restBox(profile.current.size));
    if (!w) return afterAnimation();
    const flower = noteFlower(w);
    const last = FRAME_COUNT - 1;
    paint({ flower, frame: last, fade: 0, alpha: 1, glow: 0, tint });
    await invoke("set_clickthrough", { on: true });
    run({
      startedAt: performance.now(),
      sample: (t) =>
        t >= CLOSE_MS
          ? null
          : { flower, frame: Math.round(last * (1 - t / CLOSE_MS)), fade: dissolve(t, CLOSE_MS), alpha: 1, glow: 0, tint },
      done: afterAnimation,
    });
  }

  // Esc: the box hides, the note stays waiting (the tray says "1 note waiting").
  const hideNote = () => closeNote("fold");

  // Saved and shown. The last meeting of the day goes on to the evening questions, once a day.
  async function noteDone() {
    const w = noteRef.current;
    if (w?.last && !(await loadDay(dayKey(new Date()))).done) return closeNote("evening");
    return closeNote("fold");
  }

  // Clicking a bloom folds it shut early. Clicking the flower while it just sits there opens the vase.
  function onFlowerClick() {
    const a = anim.current;
    if (bloomActive.current && a && foldAt.current === null) {
      foldAt.current = performance.now() - a.startedAt;
    } else if (!bloomActive.current && !cardOpen.current && !noticeRef.current) {
      invoke("open_vase");
    }
  }

  // ------------------------------------------------------------ "Arrange for a minute?"
  // After the third meeting in a row (and not the last of the day, which goes on to the evening questions),
  // the box offers a minute at the vase. "Not for me" hides that offer for good.
  async function arrangeOffer(): Promise<boolean> {
    const w = noteRef.current;
    if (!w || w.last || feedback.current.hidden.includes(ARRANGE_IDEA_ID)) return false;
    try {
      const from = new Date(w.endedMs);
      from.setHours(0, 0, 0, 0);
      const data = await invoke<{ stems: StemRow[] }>("vase_stems", { fromMs: from.getTime(), toMs: from.getTime() + 24 * 3600 * 1000 });
      return meetingsInARow(data.stems, w.id) >= IN_A_ROW;
    } catch {
      return false; // the offer is a bonus: if it cannot be worked out, the box just folds
    }
  }

  async function arrangeNow() {
    await closeNote("fold");
    invoke("open_vase");
  }

  function neverArrange() {
    const next = dislikeIdea(feedback.current, ARRANGE_IDEA_ID, "arrange");
    feedback.current = next;
    saveFeedback(next);
    noteDone();
  }

  // ------------------------------------------------------------ the day
  // The start time: the flower of that hour opens.
  async function wake() {
    mode.current = "work";
    rememberOnce("openedAt"); // the first opening of the day is the one the card shows
    const target = staticSample()!;
    paint({ ...target, frame: 0 });
    await invoke("set_clickthrough", { on: true });
    await invoke("show_flower");
    run({
      startedAt: performance.now(),
      sample: (t) =>
        t >= WAKE_MS ? null : { ...target, frame: Math.round(Math.min(1, t / WAKE_MS) * target.frame) },
      done: afterAnimation,
    });
  }

  // The end time: the flower of that hour closes slowly, then the evening begins.
  async function closeDay() {
    const p = profile.current;
    const from = staticSample()!; // the day's flower as it is now (read before the mode changes)
    mode.current = "closing";
    rememberOnce("closedAt");
    const last = FRAME_COUNT - 1;
    const glow = glowToday();
    await invoke("set_clickthrough", { on: true });
    run({
      startedAt: performance.now(),
      sample: (t) => {
        if (t >= DAY_CLOSE_MS) return null;
        // first second: the day's flower dissolves away, square by square
        if (t < DISSOLVE_MS) {
          return { ...from, fade: Math.floor((t / DISSOLVE_MS) * DISSOLVE_STEPS) / DISSOLVE_STEPS };
        }
        // then the closing flower of the evening folds shut, slowly
        const into = t - DISSOLVE_MS;
        const span = DAY_CLOSE_MS - DISSOLVE_MS;
        return { flower: closingFlower(p.end), frame: Math.round(last * (1 - into / span)), fade: 0, alpha: 1, glow };
      },
      done: () => {
        mode.current = "after";
        pressToday();
        openEveningIfNeeded();
      },
    });
  }

  // Show the evening card once a day, unless it was already finished.
  async function openEveningIfNeeded() {
    const record = await loadDay(dayKey(new Date())); // read fresh: the app may have run past midnight
    if (record.done) {
      afterAnimation();
      return;
    }
    cardOpen.current = true;
    setEvening(true);
    await invoke("resize_flower", cardBox(profile.current.size));
    await applyBase();
  }

  // Remember the time of day's first opening or closing, for the card ("9:58").
  async function rememberOnce(field: "openedAt" | "closedAt") {
    const key = dayKey(new Date());
    const record = await loadDay(key);
    if (!record[field]) await saveDay(key, { [field]: clockText(new Date()) });
  }

  // One more meeting (or several) bloomed today. Only the number is kept, never a title.
  async function countMeetings(count: number) {
    const key = dayKey(new Date());
    const record = await loadDay(key);
    await saveDay(key, { meetings: record.meetings + count });
  }

  // Draw tonight's pressed flower card, save it in Pictures, and say where it went.
  async function makeCard(): Promise<string | null> {
    try {
      const now = new Date();
      const key = dayKey(now);
      const record = await loadDay(key);
      const p = profile.current;
      const canvas = await renderCard({
        flower: closingFlower(p.end),
        date: now,
        opened: record.openedAt || plainTime(p.start), // if the app was not running then, use your set time
        closed: record.closedAt || plainTime(p.end),
        meetings: record.meetings,
        promise: record.promised,
        glow: glowToday(),
      });
      const png = await cardToPng(canvas);
      const path = await invoke<string>("save_card", png, { headers: { filename: `flower-clock-${key}.png` } });
      await saveDay(key, { cardPath: path });
      return path;
    } catch {
      return null; // the card is a bonus: if it fails, the evening carries on
    }
  }

  // At the end time, today's vase is pressed into a herbarium page. The page itself lives in the herbarium window
  // (it is made from the notes and the arrangement); here the day's arrangement is settled and a picture that is safe
  // to share is saved in Pictures (no meeting names, no notes). Once a day.
  const pressing = useRef(false);
  async function pressToday() {
    if (pressing.current) return;
    pressing.current = true;
    try {
      const now = new Date();
      const key = dayKey(now);
      if ((await loadDay(key)).pressedPath) return;
      const from = new Date(now);
      from.setHours(0, 0, 0, 0);
      const data = await invoke<{ stems: StemRow[]; hourCounts: HourCount[] }>("vase_stems", {
        fromMs: from.getTime(),
        toMs: from.getTime() + 24 * 3600 * 1000,
      });
      if (data.stems.length === 0) return; // no meetings, no page
      const stems = stemsForDay(data.stems, data.hourCounts, seasonFor(now));
      const placed = autoArrange(stems, await loadVase(key)); // a vase you never touched is set down gently
      await saveVase(key, placed);
      const canvas = await renderShare({
        date: now,
        meetings: data.stems.length,
        layer: buildPressed(stems, placed, "light"),
        glow: glowToday(),
      });
      const png = await cardToPng(canvas);
      const path = await invoke<string>("save_card", png, { headers: { filename: `herbarium-${key}.png` } });
      await saveDay(key, { pressedPath: path });
    } catch {
      // the picture is a bonus: if it fails, the day carries on, and tries again at the next check
    } finally {
      pressing.current = false;
    }
  }

  // Save what was typed, as it is typed in.
  async function saveAnswer(patch: Partial<DayRecord>) {
    await saveDay(dayKey(new Date()), patch);
  }

  async function closeEvening() {
    await saveAnswer({ done: true });
    cardOpen.current = false;
    setEvening(false);
    await invoke("set_typing", { on: false });
    await invoke("resize_flower", restBox(profile.current.size));
    await applyBase(); // the flower stays, closed and a little dim
  }

  // Checked every few seconds: has the clock crossed the start or the end time?
  function clockTick() {
    if (anim.current || cardOpen.current) return; // an animation or the card is busy; check again soon
    const phase = phaseAt(new Date(), profile.current);
    const m = mode.current;
    if (phase === "before") {
      if (m !== "hidden") {
        mode.current = "hidden";
        applyBase();
      }
    } else if (phase === "work") {
      if (m === "hidden" || m === "after") wake();
      else applyBase(); // the petals follow the time left
    } else if (m === "work") {
      closeDay();
    } else if (m === "hidden") {
      // the app started after the end time: show the closed flower, and the card if it is still due
      mode.current = "after";
      pressToday();
      applyBase().then(openEveningIfNeeded);
    }
  }

  // ------------------------------------------------------------ "Please sign in again"
  async function showNotice() {
    if (anim.current || cardOpen.current) return; // never in the middle of something
    noticeRef.current = true;
    setNotice(true);
    await invoke("set_clickthrough", { on: false });
    await invoke("show_flower");
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => hideNotice(true), 20000);
  }

  function hideNotice(restore: boolean) {
    window.clearTimeout(noticeTimer.current);
    if (!noticeRef.current) return;
    noticeRef.current = false;
    setNotice(false);
    if (restore && !anim.current) applyBase();
  }

  function onNoticeClick() {
    invoke("open_settings"); // opens the Setup window so you can sign in
    hideNotice(true);
  }

  // While a "last time" note is showing, only that note catches clicks (the rest still passes through).
  useEffect(() => {
    if (!lastTime) {
      invoke("clear_hit_rect");
      return;
    }
    const place = () => {
      const r = lastTimeBox.current?.getBoundingClientRect();
      if (r) invoke("set_hit_rect", { x: r.left, y: r.top, width: r.width, height: r.height });
    };
    const timer = window.setTimeout(place, 150); // after the window has grown
    return () => window.clearTimeout(timer);
  }, [lastTime]);

  // ------------------------------------------------------------ start up
  useEffect(() => {
    // "Bloom now" in the tray menu sends this message (a short test bloom).
    const stopBloom = listen<{ flower?: FlowerId } | null>("bloom", (event) => {
      bloom(event.payload?.flower ?? "lily");
    });
    // A meeting 10 minutes away: the calendar reader sends this, and the bud begins.
    const stopBud = listen<BudInfo>("bud", (event) => {
      countMeetings(event.payload.count ?? 1); // only the number is kept, never a title
      bud(event.payload);
    });
    // A meeting just ended (or "N notes waiting" was clicked in the tray): open a note box.
    const stopNoteBox = listen<Waiting>("note-box", (event) => openNote(event.payload));
    const stopOpenNote = listen("open-note", async () => {
      const waiting = await nextWaiting();
      if (waiting) openNote(waiting);
    });
    const stopNotices = listen("needs-signin", () => showNotice());
    // Settings were changed (new start time, end time, city...): look again at the clock.
    const stopProfile = listen("profile-changed", async () => {
      const before = profile.current.size;
      profile.current = await loadProfile();
      if (profile.current.size !== before) {
        // a new widget size: load its pictures, resize the window (unless a box or card is open), and paint again
        await loadSprites(profile.current.size, window.devicePixelRatio || 1);
        lastDrawn.current = "";
        if (!cardOpen.current && !noteRef.current && !activeBud.current) {
          await invoke("resize_flower", restBox(profile.current.size));
        }
        if (!anim.current) applyBase();
      }
      clockTick();
    });

    (async () => {
      profile.current = await loadProfile();
      feedback.current = await loadFeedback();
      await loadSprites(profile.current.size, window.devicePixelRatio || 1); // the flower pictures for this size, before anything is painted
      await invoke("resize_flower", restBox(profile.current.size));
      clockTick();
    })();
    const timer = window.setInterval(clockTick, 10_000);

    // If Windows switches between light and dark, repaint in the new colours straight away.
    const onThemeChange = () => {
      lastDrawn.current = "";
      if (!anim.current) applyBase();
    };
    darkQuery.addEventListener("change", onThemeChange);

    return () => {
      window.clearInterval(timer);
      darkQuery.removeEventListener("change", onThemeChange);
      stopBloom.then((stop) => stop());
      stopBud.then((stop) => stop());
      stopNoteBox.then((stop) => stop());
      stopOpenNote.then((stop) => stop());
      window.clearTimeout(slowTimer.current);
      stopNotices.then((stop) => stop());
      stopProfile.then((stop) => stop());
      cancelAnimationFrame(raf.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={
        evening ? "stage with-card" : note ? "stage with-note" : budLabel || lastTime ? "stage with-label" : "stage"
      }
    >
      {note && (
        <NoteBox
          key={note.id}
          meeting={note}
          feeling={feeling}
          onFeeling={chooseFeeling}
          onHide={hideNote}
          onDone={noteDone}
          offerArrange={arrangeOffer}
          onArrange={arrangeNow}
          onNeverArrange={neverArrange}
        />
      )}
      {evening && (
        <Evening
          profile={profile.current}
          feedback={feedback.current}
          onSave={saveAnswer}
          onCard={makeCard}
          onFeedback={(fb) => {
            feedback.current = fb;
            saveFeedback(fb);
          }}
          onClose={closeEvening}
        />
      )}
      <canvas ref={canvasRef} onClick={onFlowerClick} />
      {budLabel && !evening && <div className="bud-label">{budLabel}</div>}
      {lastTime && !evening && !note && (
        <button
          ref={lastTimeBox}
          className="last-time"
          onClick={() => invoke("open_herbarium", { query: lastTime.person })}
          title="Open your notes with them"
        >
          <span className="last-time-title">Last time with {lastTime.person}</span>
          {lastTime.lines.map((line, i) => (
            <span className="last-time-line" key={i}>
              <Amounts text={line} />
            </span>
          ))}
        </button>
      )}
      {notice && (
        <button className="notice" onClick={onNoticeClick}>
          Please sign in again
        </button>
      )}
    </div>
  );
}
