// ideas.ts: one warm, off-screen idea for the evening, picked from what the person ticked.
// Always an invitation, never an order ("Maybe...", "Would you like...").
//
// "More like this" makes ideas with the same tag a little more likely.
// "Not for me" hides that idea for good and makes its tag a little less likely.
// Everything is kept on this computer only.

import { splitPeople } from "./profile";
import type { Profile } from "./profile";
import { CITY_IDEAS } from "./cityIdeas";

export interface Idea {
  id: string;
  tag: string; //     one of the relax ids in profile.ts (or "own" / "city")
  text: string; //    shown when we have no person to suggest
  withPerson?: string; // shown instead when the person named people. "{person}" is replaced.
}

export interface Feedback {
  more: Record<string, number>; // tag -> how many times "More like this" was pressed
  hidden: string[]; //             idea ids pressed "Not for me"
  lessTags: Record<string, number>; // tag -> how many times "Not for me" was pressed
}

export const EMPTY_FEEDBACK: Feedback = { more: {}, hidden: [], lessTags: {} };

// "Arrange for a minute?" is offered after 3 meetings in a row (see NoteBox.tsx). It is hidden for good,
// like any idea, when "Not for me" is pressed on it.
export const ARRANGE_IDEA_ID = "arrange";

export const IDEAS: Idea[] = [
  { id: "food-1", tag: "food", text: "Time for some good food. Maybe something warm you have not made in a while?", withPerson: "Time for some good food. Maybe call {person}?" },
  { id: "food-2", tag: "food", text: "Would a slow dinner feel good tonight? Plate it nicely, just for you.", withPerson: "Would a slow dinner feel good tonight? Maybe share it with {person}." },
  { id: "food-3", tag: "food", text: "Maybe tea and something sweet, without a screen in sight." },
  { id: "walk-1", tag: "walk", text: "The light is soft right now. Would a short walk, with no destination, feel nice?", withPerson: "The light is soft right now. Maybe a short walk with {person}?" },
  { id: "walk-2", tag: "walk", text: "Maybe step outside for ten minutes and notice three small things on your street." },
  { id: "walk-3", tag: "walk", text: "A slow lap around the block could be a good way to put the day down." },
  { id: "reading-1", tag: "reading", text: "Maybe a few pages of a book you have been saving? Even ten is plenty." },
  { id: "reading-2", tag: "reading", text: "Would you like to read something just because it is lovely tonight?" },
  { id: "reading-3", tag: "reading", text: "A chapter by a lamp, maybe? The phone can rest in another room." },
  { id: "film-1", tag: "film", text: "Perhaps tonight is for one episode of something that makes you feel at home.", withPerson: "Perhaps tonight is for a film. Would {person} like to watch it with you?" },
  { id: "film-2", tag: "film", text: "Would an old favourite film feel like a good friend tonight?" },
  { id: "film-3", tag: "film", text: "Maybe pick a drama you have wanted to start, and let it take the evening." },
  { id: "music-1", tag: "music", text: "Maybe put on an album from start to finish, with nothing else to do." },
  { id: "music-2", tag: "music", text: "Would a song from a year you loved be nice to hear tonight?" },
  { id: "music-3", tag: "music", text: "Perhaps hum or play something, even badly. It still counts." },
  { id: "cooking-1", tag: "cooking", text: "Would you like to cook something slowly tonight, with the good chopping board?", withPerson: "Would you like to cook something slowly tonight? Maybe {person} could join you." },
  { id: "cooking-2", tag: "cooking", text: "Maybe try one new recipe, small and simple, just to see how it smells." },
  { id: "cooking-3", tag: "cooking", text: "Soup, bread, or rice, whatever the day asks for. Maybe cook it unhurried." },
  { id: "craft-1", tag: "craft", text: "Would your hands like something to make tonight? A few stitches, a few lines." },
  { id: "craft-2", tag: "craft", text: "Maybe lay out your materials and see what wants to happen." },
  { id: "craft-3", tag: "craft", text: "A small unfinished project might be glad to see you tonight." },
  { id: "family-1", tag: "family", text: "Maybe call someone at home just to hear how their day went.", withPerson: "Maybe call {person} just to hear how their day went." },
  { id: "family-2", tag: "family", text: "Would sitting together over something small and warm feel good?", withPerson: "Would sitting with {person} over something small and warm feel good?" },
  { id: "family-3", tag: "family", text: "Perhaps send a photo of something you saw today to someone you love.", withPerson: "Perhaps send {person} a photo of something you saw today." },
  { id: "friends-1", tag: "friends", text: "Would a friend like to hear from you tonight? A short message is enough.", withPerson: "Would {person} like to hear from you tonight? A short message is enough." },
  { id: "friends-2", tag: "friends", text: "Maybe meet someone for a coffee or a walk this week, and ask tonight.", withPerson: "Maybe ask {person} to meet for a coffee this week." },
  { id: "friends-3", tag: "friends", text: "Perhaps an old friend has been on your mind. Tonight could be the night to say hello." },
  { id: "partner-1", tag: "partner", text: "Maybe sit down together with no plan at all, and see what you talk about.", withPerson: "Maybe sit down with {person} with no plan at all, and see what you talk about." },
  { id: "partner-2", tag: "partner", text: "Would a small thank-you feel good to give tonight?", withPerson: "Would a small thank-you for {person} feel good to give tonight?" },
  { id: "partner-3", tag: "partner", text: "Perhaps cook or walk side by side, and leave the phones behind." },
  { id: "hobby-1", tag: "hobby", text: "Is your hobby group meeting soon? Maybe tonight is a good time to prepare something small." },
  { id: "hobby-2", tag: "hobby", text: "Would you like to spend an hour on the thing you do just for love?" },
  { id: "hobby-3", tag: "hobby", text: "Perhaps message your group with one thing you are excited about." },
];

const TAG_BASE = 1; //   every ticked tag starts equal
const TAG_MIN = 0.2; //  "Not for me" never makes a tag disappear completely

// How likely a tag is to be chosen, from the feedback so far.
export function tagWeight(tag: string, fb: Feedback): number {
  const w = TAG_BASE + (fb.more[tag] ?? 0) * 0.8 - (fb.lessTags[tag] ?? 0) * 0.4;
  return Math.max(TAG_MIN, w);
}

// Replace {person} with the first, or a rotating, person from "people".
function fill(idea: Idea, people: string[], rng: () => number): string {
  if (idea.withPerson && people.length > 0) {
    const person = people[Math.floor(rng() * people.length)];
    return idea.withPerson.replace("{person}", person);
  }
  return idea.text;
}

export interface PickedIdea {
  id: string;
  tag: string;
  text: string;
}

// All ideas this person could be offered tonight.
export function eligibleIdeas(profile: Profile, fb: Feedback): Idea[] {
  const ticked = new Set(profile.relax);
  const pool: Idea[] = IDEAS.filter((i) => ticked.has(i.tag));

  // their own words become an idea too
  const own = profile.ownWords.trim();
  if (own) {
    pool.push({ id: "own", tag: "own", text: `You wrote "${own}". Maybe tonight is a good night for it?` });
  }

  // ideas for their city (the list the user will paste in, see cityIdeas.ts)
  pool.push(...(CITY_IDEAS[profile.city] ?? []));

  return pool.filter((i) => !fb.hidden.includes(i.id));
}

// Pick one idea. `seen` holds ideas already shown tonight, so "Another idea" is always different.
// Returns null only if there is nothing at all to offer.
export function pickIdea(profile: Profile, fb: Feedback, seen: string[], rng: () => number = Math.random): PickedIdea | null {
  let pool = eligibleIdeas(profile, fb);
  if (pool.length === 0) return null;

  // keep to ideas not shown yet; once all were shown, start over (but not the one just shown)
  const fresh = pool.filter((i) => !seen.includes(i.id));
  if (fresh.length > 0) pool = fresh;
  else if (pool.length > 1) pool = pool.filter((i) => i.id !== seen[seen.length - 1]);

  // weighted pick: a liked tag is more likely, a disliked tag less
  const weights = pool.map((i) => tagWeight(i.tag, fb));
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  let chosen = pool[pool.length - 1];
  for (let k = 0; k < pool.length; k++) {
    roll -= weights[k];
    if (roll < 0) {
      chosen = pool[k];
      break;
    }
  }
  return { id: chosen.id, tag: chosen.tag, text: fill(chosen, splitPeople(profile.people), rng) };
}

// "More like this" on an idea.
export function likeIdea(fb: Feedback, tag: string): Feedback {
  return { ...fb, more: { ...fb.more, [tag]: (fb.more[tag] ?? 0) + 1 } };
}

// "Not for me" on an idea.
export function dislikeIdea(fb: Feedback, id: string, tag: string): Feedback {
  return {
    ...fb,
    hidden: fb.hidden.includes(id) ? fb.hidden : [...fb.hidden, id],
    lessTags: { ...fb.lessTags, [tag]: (fb.lessTags[tag] ?? 0) + 1 },
  };
}
