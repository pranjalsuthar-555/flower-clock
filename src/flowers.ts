// flowers.ts: the list of flowers the app can bloom, and which one belongs to which hour.

import { type Chart } from "./pixel";
import { FRAMES as lily } from "./lily";
import { FRAMES as pimpernel } from "./pimpernel";
import { FRAMES as iceplant } from "./iceplant";
import { FRAMES as hawksbeard } from "./hawksbeard";
import { FRAMES as poppy } from "./poppy";
import { FRAMES as daylily } from "./daylily";

export type FlowerId = "hawksbeard" | "lily" | "pimpernel" | "iceplant" | "poppy" | "daylily";

export interface Flower {
  name: string; // English name
  latin: string; // Latin name, as Linnaeus wrote it
  frames: Chart[]; // frame 0 = closed bud ... last frame = fully open
}

export const FLOWERS: Record<FlowerId, Flower> = {
  hawksbeard: { name: "pink hawksbeard", latin: "Crepis rubra", frames: hawksbeard },
  lily: { name: "white water lily", latin: "Nymphaea alba", frames: lily },
  pimpernel: { name: "scarlet pimpernel", latin: "Anagallis arvensis", frames: pimpernel },
  iceplant: { name: "ice plant", latin: "Mesembryanthemum crystallinum", frames: iceplant },
  poppy: { name: "Iceland poppy", latin: "Papaver nudicaule", frames: poppy },
  daylily: { name: "orange day lily", latin: "Hemerocallis fulva", frames: daylily },
};

// Which flower blooms for a meeting that starts at this hour (0 to 23, local time).
// Linnaeus: the scarlet pimpernel opens at 9, the ice plant at 10, and the water lily
// is our flower for every other daytime hour.
export function flowerForHour(hour: number): FlowerId {
  if (hour === 9) return "pimpernel";
  if (hour === 10) return "iceplant";
  return "lily";
}
