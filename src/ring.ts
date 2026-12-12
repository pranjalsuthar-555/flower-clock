// ring.ts: the shape of the Flower clock: a ring of 24 hours (your time, noon at the top) with one flower for each person.
// A flower is open while it is working hours there and closed at night. Nothing here draws; it only works out where things go.

import { angleOf, isOpen, minuteOfDay, openInYourDay, type Person } from "./zones";

export const RING_GRID = 96; //    the ring is 96 x 96 squares
export const CENTRE = 48;
export const TICK_R = 34; //       the 24 hour marks
export const ARC_R = 29; //        the first working-hours arc; the next ones sit 3 squares further in
export const ARC_STEP = 3;
export const FLOWER_R = 41; //     flowers sit just outside the hour marks
export const FLOWER_SIZE = 9;
const MIN_APART = 0.26; //         radians between neighbouring flowers

// The letters of the palette used for people, one each (see pixel.ts).
export const PEOPLE_COLOURS = ["D", "O", "B", "G", "R"];

export interface Placed {
  index: number; //   which person
  colour: string; //  palette letter
  from: number; //    working hours as minutes of YOUR day
  to: number;
  open: boolean; //   open at the moment shown
  radius: number; //  of their arc
  angle: number; //   where their flower sits
  x: number; //       the flower's centre, in squares
  y: number;
}

export const pointAt = (angle: number, radius: number) => ({
  x: CENTRE + Math.sin(angle) * radius,
  y: CENTRE - Math.cos(angle) * radius,
});

// Flowers that would sit on top of each other are nudged apart along the ring.
export function spread(angles: number[]): number[] {
  const out = [...angles];
  for (let round = 0; round < 40; round++) {
    const order = out.map((_, i) => i).sort((i, j) => out[i] - out[j]);
    let moved = false;
    for (let k = 0; k < order.length; k++) {
      const i = order[k];
      const j = order[(k + 1) % order.length];
      if (i === j) continue;
      let gap = out[j] - out[i];
      if (k === order.length - 1) gap += Math.PI * 2;
      if (gap < MIN_APART) {
        const push = (MIN_APART - gap) / 2 + 0.001;
        out[i] -= push;
        out[j] += push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return out;
}

// Where everything goes, for the moment `ms` (now, or the time you picked).
export function layoutRing(people: Person[], ms: number, home: string): Placed[] {
  const placed = people.map((p, index) => {
    const { from, to } = openInYourDay(p, ms, home);
    const length = (to - from + 1440) % 1440;
    const middle = (from + length / 2) % 1440;
    return {
      index,
      colour: PEOPLE_COLOURS[index % PEOPLE_COLOURS.length],
      from,
      to,
      open: isOpen(minuteOfDay(ms, p.zone), p.start, p.end),
      radius: ARC_R - ARC_STEP * index,
      angle: angleOf(middle),
    };
  });
  const angles = spread(placed.map((p) => p.angle));
  return placed.map((p, i) => ({ ...p, angle: angles[i], ...pointAt(angles[i], FLOWER_R) }));
}

// The flower under the pointer (in squares), if any.
export function flowerAt(items: Placed[], x: number, y: number): Placed | null {
  let best: Placed | null = null;
  let bestDist = FLOWER_SIZE / 2 + 1;
  for (const it of items) {
    const d = Math.hypot(it.x - x, it.y - y);
    if (d <= bestDist) {
      best = it;
      bestDist = d;
    }
  }
  return best;
}

// The two little flowers: letters are palette letters, "p" is the person's own colour. 9 x 9 squares.
export const OPEN_FLOWER = [
  "...ppp...",
  ".p.ppp.p.",
  "..ppppp..",
  "pppCCCppp",
  "pppCCCppp",
  "pppCCCppp",
  "..ppppp..",
  ".p..G..p.",
  "....G....",
];
export const CLOSED_FLOWER = [
  "....p....",
  "...ppp...",
  "...ppp...",
  "..ppppp..",
  "..ppppp..",
  "...GGG...",
  "...GGG...",
  "....G....",
  "....G....",
];
