// feelings.ts: the six feelings in the note box, and the petal colours each one gives the flower.
// Only the three petal shades (P pale, S middle, D deep) change; the stem, leaves and water stay as drawn.
// "worried" is a pink-grey, as in the plan.

import type { Theme } from "./pixel";

export type FeelingId = "calm" | "glad" | "tired" | "worried" | "stuck" | "fired up";

interface Shades {
  P: string;
  S: string;
  D: string;
}

export interface Feeling {
  id: FeelingId;
  label: string;
  light: Shades;
  dark: Shades; // brighter, for Windows dark mode
}

export const FEELINGS: Feeling[] = [
  {
    id: "calm",
    label: "calm",
    light: { P: "#e3f2fb", S: "#a5d0ee", D: "#5b9fd0" }, // soft sky blue
    dark: { P: "#bdf3ff", S: "#5fd3ff", D: "#2a8fd6" },
  },
  {
    id: "glad",
    label: "glad",
    light: { P: "#fdf1c8", S: "#f8d37a", D: "#f08c3a" }, // cream and warm orange
    dark: { P: "#fff6b8", S: "#ffd85a", D: "#ffa43a" },
  },
  {
    id: "tired",
    label: "tired",
    light: { P: "#ece6ec", S: "#c9bccb", D: "#8f7d97" }, // grey lilac
    dark: { P: "#d9d0e6", S: "#a899c4", D: "#7a6aa6" },
  },
  {
    id: "worried",
    label: "worried",
    light: { P: "#f3e4e8", S: "#d9b7c1", D: "#a8808d" }, // pink-grey
    dark: { P: "#f0cfe0", S: "#c58aa8", D: "#96577d" },
  },
  {
    id: "stuck",
    label: "stuck",
    light: { P: "#dfe4f2", S: "#9aa8d0", D: "#4a5c96" }, // dusty navy
    dark: { P: "#b9c4ff", S: "#7b8dff", D: "#4a5cd6" },
  },
  {
    id: "fired up",
    label: "fired up",
    light: { P: "#f9d0d6", S: "#e8798f", D: "#a52a48" }, // deep red
    dark: { P: "#ffb3c6", S: "#ff4f7a", D: "#ff1f5e" },
  },
];

// The petal colours to paint over the flower's own palette (or null for no feeling chosen).
export function petalShades(id: FeelingId | null | undefined, theme: Theme): Shades | null {
  const found = FEELINGS.find((f) => f.id === id);
  return found ? found[theme] : null;
}
