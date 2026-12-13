// Setup.tsx: the Settings window. Here you set up your day (see YourDay.tsx), connect
// Google accounts and choose which of their calendars count as meetings. It opens by itself the first time, and any
// time from the tray menu ("Settings").
//
// Fonts: titles, buttons and times = Mono Biletik, sentences = Limkin Pixel (set in fonts.css).

import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { loadSprites, spriteGrid } from "./sprites";
import YourDay from "./YourDay";
import WorkWith from "./WorkWith";
import "./setup.css";

interface Account {
  email: string;
  calendars: string[]; // ids of the calendars that count
  needsSignin: boolean;
}

interface CalendarRow {
  id: string;
  name: string;
  primary: boolean;
  selected: boolean;
}

// The pixel lily at the top of the window: the fully open picture, one square per square of its grid.
function LilyMark() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    loadSprites("medium", 1).then(() => {
      const el = canvas.current;
      const grid = spriteGrid("lily", 6, "medium", 1);
      if (!el || !grid) return;
      const ratio = window.devicePixelRatio || 1;
      const cell = Math.max(1, Math.floor(ratio)); // whole device pixels per square
      el.width = el.height = grid.width * cell;
      el.style.width = el.style.height = `${(grid.width * cell) / ratio}px`;
      const ctx = el.getContext("2d")!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(grid, 0, 0, el.width, el.height);
    });
  }, []);
  return <canvas ref={canvas} className="lily-mark" aria-hidden="true" />;
}

// One connected Google account and the calendars under it.
function AccountCard({ account, onChanged }: { account: Account; onChanged: () => void }) {
  const [rows, setRows] = useState<CalendarRow[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sure, setSure] = useState(false); // "Remove?" asks once more

  useEffect(() => {
    setRows(null);
    setProblem(null);
    invoke<CalendarRow[]>("list_calendars", { email: account.email })
      .then(setRows)
      .catch((e) => setProblem(String(e)));
  }, [account.email, account.needsSignin]);

  function toggle(id: string) {
    if (!rows) return;
    const next = rows.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r));
    setRows(next);
    invoke("save_calendars", { email: account.email, ids: next.filter((r) => r.selected).map((r) => r.id) });
  }

  async function remove() {
    await invoke("remove_account", { email: account.email });
    onChanged();
  }

  return (
    <section className="account">
      <header className="account-head">
        <span className="email">{account.email}</span>
        {sure ? (
          <span className="remove-ask">
            Remove?{" "}
            <button className="link" onClick={remove}>
              Yes
            </button>{" "}
            <button className="link" onClick={() => setSure(false)}>
              No
            </button>
          </span>
        ) : (
          <button className="link" onClick={() => setSure(true)}>
            Remove
          </button>
        )}
      </header>

      {problem && <p className="problem">{problem}</p>}
      {!rows && !problem && <p className="quiet">Looking at your calendars...</p>}

      {rows && (
        <>
          <p className="quiet">Tick the calendars where your meetings live.</p>
          <ul className="calendars">
            {rows.map((r) => (
              <li key={r.id}>
                <label>
                  <input type="checkbox" checked={r.selected} onChange={() => toggle(r.id)} />
                  <span className="box" aria-hidden="true" />
                  <span className="name">{r.name}</span>
                </label>
              </li>
            ))}
          </ul>
          {rows.every((r) => !r.selected) && (
            <p className="problem">Nothing is ticked, so no flower will bloom for this account.</p>
          )}
        </>
      )}
    </section>
  );
}

export default function Setup() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function load() {
    setAccounts(await invoke<Account[]>("get_accounts"));
  }
  useEffect(() => {
    load();
  }, []);

  // Opens the browser. Comes back when the person has chosen an account (or given up).
  async function connect() {
    setWaiting(true);
    setProblem(null);
    try {
      await invoke("connect_google");
      await load();
    } catch (e) {
      setProblem(String(e));
    } finally {
      setWaiting(false);
    }
  }

  const needAgain = accounts?.filter((a) => a.needsSignin) ?? [];
  const first = accounts !== null && accounts.length === 0;

  return (
    <main className="setup">
      <header className="masthead">
        <LilyMark />
        <div>
          <h1>Flower Clock</h1>
          <p className="tagline">A flower that follows your meetings.</p>
        </div>
      </header>

      <YourDay />

      <WorkWith />

      <h2>Your calendars</h2>
      <p className="promise">
        Flower Clock reads only the time your meetings start. It never keeps their titles, and it never changes your
        calendar.
      </p>

      {needAgain.length > 0 && (
        <p className="problem">
          Please sign in again: {needAgain.map((a) => a.email).join(", ")}. Use the button below and pick the same
          account.
        </p>
      )}

      {accounts?.map((a) => <AccountCard key={a.email} account={a} onChanged={load} />)}

      {problem && <p className="problem">{problem}</p>}

      <div className="actions">
        <button className="primary" onClick={connect} disabled={waiting || accounts === null}>
          {waiting ? "Waiting for your browser..." : first ? "Connect Google Calendar" : "Add another Google account"}
        </button>
        <p className="hint">
          {waiting
            ? "Finish in the browser window that opened. You can pick any of your Google accounts."
            : "Google may say the app is unverified while we are in testing. Click Advanced, then Continue."}
        </p>
      </div>

      <footer className="footer">
        <button className="plain" onClick={() => getCurrentWindow().close()}>
          Done
        </button>
      </footer>
    </main>
  );
}
