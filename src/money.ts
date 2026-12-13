// money.ts: amounts in a note, shown in your home currency.
// Rates come from the free Frankfurter service (no key). They are fetched once a day and kept on this computer,
// so with no internet the last rates are used and their date is shown.

export interface Currency {
  code: string;
  name: string;
}

// What Frankfurter can convert (and Euro itself).
export const CURRENCIES: Currency[] = [
  { code: "AUD", name: "Australian Dollar" }, { code: "BRL", name: "Brazilian Real" }, { code: "CAD", name: "Canadian Dollar" },
  { code: "CHF", name: "Swiss Franc" }, { code: "CNY", name: "Chinese Yuan" }, { code: "CZK", name: "Czech Koruna" },
  { code: "DKK", name: "Danish Krone" }, { code: "EUR", name: "Euro" }, { code: "GBP", name: "British Pound" },
  { code: "HKD", name: "Hong Kong Dollar" }, { code: "HUF", name: "Hungarian Forint" }, { code: "IDR", name: "Indonesian Rupiah" },
  { code: "ILS", name: "Israeli Shekel" }, { code: "INR", name: "Indian Rupee" }, { code: "ISK", name: "Icelandic Krona" },
  { code: "JPY", name: "Japanese Yen" }, { code: "KRW", name: "South Korean Won" }, { code: "MXN", name: "Mexican Peso" },
  { code: "MYR", name: "Malaysian Ringgit" }, { code: "NOK", name: "Norwegian Krone" }, { code: "NZD", name: "New Zealand Dollar" },
  { code: "PHP", name: "Philippine Peso" }, { code: "PLN", name: "Polish Zloty" }, { code: "RON", name: "Romanian Leu" },
  { code: "SEK", name: "Swedish Krona" }, { code: "SGD", name: "Singapore Dollar" }, { code: "THB", name: "Thai Baht" },
  { code: "TRY", name: "Turkish Lira" }, { code: "USD", name: "US Dollar" }, { code: "ZAR", name: "South African Rand" },
];
const CODES = new Set(CURRENCIES.map((c) => c.code));

// A first guess for the home currency, from the computer's language and region (it can be changed in Settings).
const REGION_CURRENCY: Record<string, string> = {
  IN: "INR", JP: "JPY", GB: "GBP", US: "USD", CA: "CAD", AU: "AUD", NZ: "NZD", CH: "CHF", SE: "SEK", NO: "NOK", DK: "DKK",
  PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON", TR: "TRY", BR: "BRL", MX: "MXN", ZA: "ZAR", CN: "CNY", HK: "HKD", SG: "SGD",
  KR: "KRW", TH: "THB", MY: "MYR", PH: "PHP", ID: "IDR", IL: "ILS", IS: "ISK",
};
export function guessHomeCurrency(language: string): string {
  const region = /[-_]([A-Za-z]{2})\b/.exec(language)?.[1]?.toUpperCase() ?? "";
  return REGION_CURRENCY[region] ?? "EUR";
}

// ------------------------------------------------ finding amounts in text
export interface Found {
  start: number;
  end: number;
  value: number;
  currency: string;
}

const SYMBOLS: Record<string, string> = { "€": "EUR", "$": "USD", "£": "GBP", "¥": "JPY", "₹": "INR", "₩": "KRW" };
const WORDS: Record<string, string> = {
  euro: "EUR", euros: "EUR", dollar: "USD", dollars: "USD", pound: "GBP", pounds: "GBP", yen: "JPY",
  rupee: "INR", rupees: "INR", franc: "CHF", francs: "CHF",
};
const NUMBER = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?:\s?([kKmM])(?![A-Za-z]))?`;
const AMOUNT = new RegExp(
  String.raw`([€$£¥₹₩])\s?${NUMBER}` + //            €800, $1,200, ¥50,000, ₹5k
    String.raw`|\b([A-Z]{3})\s?${NUMBER}` + //        USD 1,200, EUR800
    String.raw`|${NUMBER}\s?(?:([A-Z]{3})\b|\b([A-Za-z]+)\b)`, // 800 euros, 50,000 JPY
  "g",
);

const times = (suffix: string | undefined) => (suffix ? (suffix.toLowerCase() === "k" ? 1e3 : 1e6) : 1);

export function findAmounts(text: string): Found[] {
  const found: Found[] = [];
  for (const m of text.matchAll(AMOUNT)) {
    let currency = "";
    let digits = "";
    let suffix: string | undefined;
    if (m[1]) {
      currency = SYMBOLS[m[1]];
      [digits, suffix] = [m[2], m[3]];
    } else if (m[4]) {
      if (!CODES.has(m[4])) continue;
      currency = m[4];
      [digits, suffix] = [m[5], m[6]];
    } else {
      const unit = m[9] ?? m[10];
      if (m[9]) {
        if (!CODES.has(m[9])) continue;
        currency = m[9];
      } else {
        currency = WORDS[unit.toLowerCase()] ?? "";
      }
      [digits, suffix] = [m[7], m[8]];
    }
    if (!currency) continue;
    const value = Number(digits.replace(/,/g, "")) * times(suffix);
    if (!Number.isFinite(value)) continue;
    const start = m.index ?? 0;
    found.push({ start, end: start + m[0].length, value, currency });
  }
  return found;
}

// ------------------------------------------------ rates
export interface Rates {
  date: string; //      the date the rates are for ("2026-12-11")
  fetchedAt: number; // when we asked (ms)
  rates: Record<string, number>; // how many of each currency one euro buys (EUR itself is 1)
}

export function convert(value: number, from: string, to: string, r: Pick<Rates, "rates">): number | null {
  const a = r.rates[from];
  const b = r.rates[to];
  if (!a || !b) return null;
  return (value / a) * b;
}

// Our two fonts have no rupee or won sign, so those two are written as their codes ("INR 80,000").
const WRITE_AS_CODE = ["INR", "KRW"];

export function format(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      currencyDisplay: WRITE_AS_CODE.includes(currency) ? "code" : "narrowSymbol",
      maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 2,
    }).format(value).replace(/\u00a0/g, " ");
  } catch {
    return `${Math.round(value)} ${currency}`;
  }
}

export const rateDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

// Frankfurter's answer -> our Rates.
export function parseRates(json: unknown, now: number): Rates | null {
  const j = json as { date?: string; rates?: Record<string, number> };
  if (!j || typeof j.date !== "string" || !j.rates || typeof j.rates !== "object") return null;
  return { date: j.date, fetchedAt: now, rates: { ...j.rates, EUR: 1 } };
}

export interface RateSources {
  read: () => Promise<Rates | null>;
  write: (r: Rates) => Promise<void>;
  fetchJson: () => Promise<unknown>;
  now: number;
}

// Once a day: use today's saved rates if there are any, else ask Frankfurter. If asking fails, use the last saved ones (offline = true).
export async function ratesForToday(src: RateSources): Promise<{ rates: Rates; offline: boolean } | null> {
  const saved = await src.read();
  if (saved && sameDay(saved.fetchedAt, src.now)) return { rates: saved, offline: false };
  try {
    const fresh = parseRates(await src.fetchJson(), src.now);
    if (fresh) {
      await src.write(fresh);
      return { rates: fresh, offline: false };
    }
  } catch {
    /* no internet, or the service is down: fall through to the saved rates */
  }
  return saved ? { rates: saved, offline: true } : null;
}

// Frankfurter's latest rates, with the euro as the base. Free, no key.
export const FRANKFURTER_URL = "https://api.frankfurter.dev/v1/latest";
