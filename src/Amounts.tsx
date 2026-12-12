// Amounts.tsx: shows a line of a note, and after every amount in it (€800, USD 1,200, ¥50,000) the same amount
// in your home currency, in small text. The rates come from the free Frankfurter service, once a day (see money.ts).
// With no internet the last saved rates are used and their date is shown.

import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { FRANKFURTER_URL, convert, findAmounts, format, guessHomeCurrency, rateDate, ratesForToday, type Rates } from "./money";
import { loadRates, loadWorld, saveRates } from "./storage";

export interface RatesNow {
  rates: Rates;
  offline: boolean;
}

// One answer shared by everything in this window: a good one is kept for the day, a "no internet" one for 10 minutes.
let shared: { promise: Promise<RatesNow | null>; at: number; day: string } | null = null;

export function getRates(force = false): Promise<RatesNow | null> {
  const now = Date.now();
  const day = new Date(now).toDateString();
  if (!force && shared && shared.day === day && now - shared.at < 10 * 60000) return shared.promise;
  const promise = ratesForToday({
    read: loadRates,
    write: saveRates,
    fetchJson: async () => {
      const ask = new AbortController();
      const timer = window.setTimeout(() => ask.abort(), 8000);
      try {
        const answer = await fetch(FRANKFURTER_URL, { signal: ask.signal });
        if (!answer.ok) throw new Error(String(answer.status));
        return await answer.json();
      } finally {
        window.clearTimeout(timer);
      }
    },
    now,
  });
  shared = { promise, at: now, day };
  return promise;
}

// Your home currency, read from the saved settings (and kept up to date when you change it).
export function useHomeCurrency(): string {
  const [home, setHome] = useState(guessHomeCurrency(navigator.language));
  useEffect(() => {
    const read = () => loadWorld().then((w) => setHome(w.currency || guessHomeCurrency(navigator.language)));
    read();
    const heard = listen("world-changed", read);
    return () => void heard.then((off) => off());
  }, []);
  return home;
}

export function useRates(): RatesNow | null {
  const [got, setGot] = useState<RatesNow | null>(null);
  useEffect(() => {
    let alive = true;
    getRates().then((r) => alive && setGot(r));
    return () => {
      alive = false;
    };
  }, []);
  return got;
}

export function Amounts({ text }: { text: string }) {
  const home = useHomeCurrency();
  const got = useRates();
  const found = got ? findAmounts(text) : [];
  if (!got || found.length === 0) return <>{text}</>;
  const pieces: React.ReactNode[] = [];
  let at = 0;
  found.forEach((f, i) => {
    pieces.push(text.slice(at, f.end));
    at = f.end;
    const value = f.currency === home ? null : convert(f.value, f.currency, home, got.rates);
    if (value !== null) {
      pieces.push(
        <small key={i} className="home-money" title={`Rates of ${got.rates.date}${got.offline ? " (no internet, last saved rates)" : ""}`}>
          {" "}≈ {format(value, home)}
          {got.offline ? ` (rates ${rateDate(got.rates.date)})` : ""}
        </small>,
      );
    }
  });
  pieces.push(text.slice(at));
  return <>{pieces}</>;
}
