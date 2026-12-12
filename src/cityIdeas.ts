// cityIdeas.ts: evening ideas that belong to one city.
// This list is EMPTY ON PURPOSE. The plan says "I will paste it in", so the real ideas
// come from the person who knows the city (for example Mumbai, Tokyo).
//
// How to add one: use the city id from cities.ts as the key, and give each idea
// a short unique id, the tag "city", and a warm invitation as the text.
//
//   mumbai: [
//     { id: "mumbai-1", tag: "city", text: "Maybe a slow walk by the sea as the light turns gold?" },
//   ],

import type { Idea } from "./ideas";

export const CITY_IDEAS: Record<string, Idea[]> = {};
