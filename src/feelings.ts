// feelings.ts: the six feelings in the note box, and the petal colours each one gives the flower.
// Only the three petal shades (P pale, S middle, D deep) change; the stem, leaves and water stay as drawn.
// "worried" is a pink-grey, as in the plan.

import { COLOUR, dotted } from "./pixel";

export type FeelingId = "calm" | "glad" | "tired" | "worried" | "stuck" | "fired up";

// A feeling changes the petals only with square dots of one of our colours, never a new colour:
// `dot` is the colour of the dots and `level` is how many of every 16 squares carry one.
interface Shades {
  P: string; // petal base (cream) with the feeling's dots
  S: string; // middle shade (sakura) with the feeling's dots
  D: string; // tips (hot pink) with the feeling's dots
}

export interface Feeling {
  id: FeelingId;
  label: string;
  dot: string;
  level: number;
}

export const FEELINGS: Feeling[] = [
  { id: "calm", label: "calm", dot: COLOUR.cobalt, level: 6 }, //      a sprinkle of sky blue
  { id: "glad", label: "glad", dot: COLOUR.white, level: 10 }, //      bright, airy white dots
  { id: "tired", label: "tired", dot: COLOUR.navy, level: 3 }, //      a few quiet dark dots
  { id: "worried", label: "worried", dot: COLOUR.navy, level: 7 }, //  more dark dots: pink-grey
  { id: "stuck", label: "stuck", dot: COLOUR.cobalt, level: 11 }, //   heavy blue
  { id: "fired up", label: "fired up", dot: COLOUR.hot, level: 14 }, // nearly all hot pink
];

// The dotted petal colours for a feeling (or null for no feeling chosen).
export function petalShades(id: FeelingId | null | undefined): Shades | null {
  const f = FEELINGS.find((x) => x.id === id);
  if (!f) return null;
  return {
    P: dotted(COLOUR.cream, f.dot, f.level / 2),
    S: dotted(COLOUR.sakura, f.dot, f.level),
    D: dotted(COLOUR.hot, f.dot, f.dot === COLOUR.hot ? 16 : f.level / 2),
  };
}
