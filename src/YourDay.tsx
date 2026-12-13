// YourDay.tsx: the "Your day" part of the Settings window.
// Start time, end time, name, what relaxes you, your own words, people for the evenings,
// your city (picked from a list, never looked up) and an age range you can skip.
// Everything saves by itself, on this computer only.

import { useEffect, useRef, useState } from "react";
import { CITIES } from "./cities";
import { AGE_RANGES, RELAX_OPTIONS, WIDGET_SIZES, isValidDay, type Profile, type WidgetSize } from "./profile";
import { loadProfile, saveProfile } from "./storage";

export default function YourDay() {
  const [p, setP] = useState<Profile | null>(null);
  const loaded = useRef(false);

  // read what was saved before; if nothing was saved yet, save the starting values once,
  // so the Settings window does not open by itself again on every start
  useEffect(() => {
    loadProfile().then((saved) => {
      setP(saved);
      saveProfile(saved);
      loaded.current = true;
    });
  }, []);

  // save a moment after every change (only when the day makes sense)
  useEffect(() => {
    if (!p || !loaded.current || !isValidDay(p)) return;
    const timer = window.setTimeout(() => saveProfile(p), 400);
    return () => window.clearTimeout(timer);
  }, [p]);

  if (!p) return null;
  const set = (change: Partial<Profile>) => setP({ ...p, ...change });
  const toggleRelax = (id: string) =>
    set({ relax: p.relax.includes(id) ? p.relax.filter((r) => r !== id) : [...p.relax, id] });

  return (
    <section className="your-day">
      <h2>Your day</h2>
      <p className="promise">Everything here stays on this computer. Nothing is sent anywhere.</p>

      <div className="times">
        <label className="field">
          <span>Day starts</span>
          <input type="time" value={p.start} onChange={(e) => set({ start: e.target.value })} />
        </label>
        <label className="field">
          <span>Day ends</span>
          <input type="time" value={p.end} onChange={(e) => set({ end: e.target.value })} />
        </label>
      </div>
      {!isValidDay(p) && <p className="problem">Your day needs to start before it ends.</p>}

      <label className="field">
        <span>Your name</span>
        <input type="text" value={p.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} />
      </label>

      <label className="field">
        <span>How big is the flower?</span>
        <select value={p.size} onChange={(e) => set({ size: e.target.value as WidgetSize })}>
          {(Object.keys(WIDGET_SIZES) as WidgetSize[]).map((id) => (
            <option key={id} value={id}>
              {WIDGET_SIZES[id].label} ({WIDGET_SIZES[id].px} pixels)
            </option>
          ))}
        </select>
      </label>

      <fieldset className="field">
        <legend>What truly relaxes you?</legend>
        <ul className="calendars">
          {RELAX_OPTIONS.map((o) => (
            <li key={o.id}>
              <label>
                <input type="checkbox" checked={p.relax.includes(o.id)} onChange={() => toggleRelax(o.id)} />
                <span className="box" aria-hidden="true" />
                <span className="name">{o.label}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <label className="field">
        <span>Or in your own words</span>
        <input type="text" value={p.ownWords} maxLength={80} onChange={(e) => set({ ownWords: e.target.value })} />
      </label>

      <label className="field">
        <span>People you want to spend evenings with</span>
        <input
          type="text"
          value={p.people}
          maxLength={120}
          placeholder="For example: Mina, Dad, Kenji"
          onChange={(e) => set({ people: e.target.value })}
        />
      </label>

      <label className="field">
        <span>Your city</span>
        <select value={p.city} onChange={(e) => set({ city: e.target.value })}>
          <option value="">Choose a city</option>
          {CITIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}, {c.country}
            </option>
          ))}
        </select>
        <small className="quiet">
          Used only to work out sunset. Flower Clock never looks up where you are.
        </small>
      </label>

      <label className="field">
        <span>Your age range (optional)</span>
        <select value={p.ageRange} onChange={(e) => set({ ageRange: e.target.value })}>
          <option value="">Skip</option>
          {AGE_RANGES.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
