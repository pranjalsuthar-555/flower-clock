// Convert.tsx: the Convert window, a quick sum. Type an amount, pick its currency, and see it in your home currency.
// You can also type it the way it is written in a note: €800, USD 1,200, ¥50,000.
// Rates: the free Frankfurter service, once a day; with no internet the last saved rates are used and their date is shown.

import { useEffect, useState } from "react";
import { CURRENCIES, convert, findAmounts, format, rateDate } from "./money";
import { useHomeCurrency, useRates } from "./Amounts";
import type { Theme } from "./pixel";

const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
const currentTheme = (): Theme => (darkQuery.matches ? "dark" : "light");

export default function Convert() {
  const [theme, setTheme] = useState<Theme>(currentTheme());
  const home = useHomeCurrency();
  const got = useRates();
  const [text, setText] = useState("100");
  const [from, setFrom] = useState("");

  useEffect(() => {
    const onTheme = () => setTheme(currentTheme());
    darkQuery.addEventListener("change", onTheme);
    return () => darkQuery.removeEventListener("change", onTheme);
  }, []);

  // until you pick one, the first currency that is not your own
  const source = from || (home === "EUR" ? "USD" : "EUR");
  const written = findAmounts(text)[0]; // "¥50,000" carries its own currency
  const currency = written ? written.currency : source;
  const value = written ? written.value : Number(text.replace(/[,\s]/g, ""));
  const ok = Number.isFinite(value) && text.trim() !== "";
  const result = got && ok ? (currency === home ? value : convert(value, currency, home, got.rates)) : null;
  const one = got ? convert(1, currency, home, got.rates) : null;

  return (
    <main className={`fc cv ${theme}`}>
      <h1>Convert</h1>
      <div className="cv-row">
        <input
          type="text"
          value={text}
          inputMode="decimal"
          aria-label="Amount"
          onChange={(e) => {
            setText(e.target.value);
            setFrom("");
          }}
        />
        <select value={currency} aria-label="Currency" onChange={(e) => setFrom(e.target.value)} disabled={!!written}>
          {CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code}, {c.name}
            </option>
          ))}
        </select>
      </div>

      <p className="cv-result">{result !== null ? `= ${format(result, home)}` : ok ? "..." : "Type an amount"}</p>
      <p className="fc-quiet">in your home currency, {home}</p>
      {one !== null && currency !== home && (
        <p className="fc-quiet">
          1 {currency} = {format(one, home)}
        </p>
      )}
      {got ? (
        <p className="fc-quiet">
          Rates of {rateDate(got.rates.date)}, from the Frankfurter service.
          {got.offline ? " No internet, so these are the last saved rates." : ""}
        </p>
      ) : (
        <p className="fc-quiet">No rates yet. They are fetched once a day, so connect to the internet once.</p>
      )}
    </main>
  );
}
