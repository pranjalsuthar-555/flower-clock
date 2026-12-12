// WorkWith.tsx: the "People and places you work with" part of the Settings window.
// Up to 5 people: a name and a city. The city's time zone comes from this computer's own time zone data (nothing is looked up online).
// Also your home currency, which notes use to show amounts in your money. Saves by itself, on this computer only.

import { useEffect, useRef, useState } from "react";
import { CURRENCIES, guessHomeCurrency } from "./money";
import { isValidDay } from "./profile";
import { EMPTY_WORLD, loadWorld, saveWorld, type World } from "./storage";
import { MAX_PEOPLE, allZones, newPerson, zoneCity, zoneForCity, type Person } from "./zones";

export default function WorkWith() {
  const [w, setW] = useState<World | null>(null);
  const loaded = useRef(false);
  const zones = useRef(allZones());

  useEffect(() => {
    loadWorld().then((saved) => {
      const world = { ...EMPTY_WORLD, ...saved, currency: saved.currency || guessHomeCurrency(navigator.language) };
      setW(world);
      saveWorld(world); // so the first guess becomes your saved choice
      loaded.current = true;
    });
  }, []);

  useEffect(() => {
    if (!w || !loaded.current) return;
    const timer = window.setTimeout(() => saveWorld(w), 400);
    return () => window.clearTimeout(timer);
  }, [w]);

  if (!w) return null;
  const change = (i: number, patch: Partial<Person>) =>
    setW({ ...w, people: w.people.map((p, at) => (at === i ? { ...p, ...patch } : p)) });
  const cityTyped = (i: number, city: string) => change(i, { city, zone: zoneForCity(city) ?? "" });

  return (
    <section className="work-with">
      <h2>People and places you work with</h2>
      <p className="promise">
        Add up to {MAX_PEOPLE} people with a name and a city. The Flower clock shows when each one is at work. The time zones
        come from this computer, not from the internet.
      </p>

      {w.people.map((p, i) => (
        <div className="person" key={i}>
          <div className="times">
            <label className="field">
              <span>Name</span>
              <input type="text" value={p.name} maxLength={30} onChange={(e) => change(i, { name: e.target.value })} />
            </label>
            <label className="field">
              <span>City</span>
              <input type="text" value={p.city} maxLength={40} onChange={(e) => cityTyped(i, e.target.value)} />
            </label>
          </div>
          {p.city.trim() && !p.zone && <p className="problem">I do not know that city. Pick its time zone below.</p>}
          <label className="field">
            <span>Time zone{p.zone ? `: ${zoneCity(p.zone)}` : ""}</span>
            <select value={p.zone} onChange={(e) => change(i, { zone: e.target.value })}>
              <option value="">Choose a time zone</option>
              {zones.current.map((z) => (
                <option key={z} value={z}>
                  {z.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </label>
          <div className="times">
            <label className="field">
              <span>Works from</span>
              <input type="time" value={p.start} onChange={(e) => change(i, { start: e.target.value })} />
            </label>
            <label className="field">
              <span>until</span>
              <input type="time" value={p.end} onChange={(e) => change(i, { end: e.target.value })} />
            </label>
          </div>
          {!isValidDay(p) && <p className="problem">Their day needs to start before it ends.</p>}
          <button className="link" onClick={() => setW({ ...w, people: w.people.filter((_, at) => at !== i) })}>
            Remove {p.name || "this person"}
          </button>
        </div>
      ))}

      <div className="actions">
        <button
          className="plain"
          disabled={w.people.length >= MAX_PEOPLE}
          onClick={() => setW({ ...w, people: [...w.people, newPerson()] })}
        >
          {w.people.length >= MAX_PEOPLE ? `That is ${MAX_PEOPLE}, the most` : "Add a person"}
        </button>
      </div>

      <label className="field">
        <span>Your home currency</span>
        <select value={w.currency} onChange={(e) => setW({ ...w, currency: e.target.value })}>
          {CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code}, {c.name}
            </option>
          ))}
        </select>
        <small className="quiet">
          Amounts in your notes (like €800) are shown in this currency, in small text. Rates come from the free Frankfurter service, once a day.
        </small>
      </label>
    </section>
  );
}
