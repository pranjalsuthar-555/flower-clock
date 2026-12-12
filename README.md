# Flower Clock

A small flower on the edge of your screen that follows your workday.
It is inspired by Carl Linnaeus's floral clock (*Philosophia Botanica*, 1751),
where flowers open and close at set hours.

## What it does so far (first milestone: "First bloom")

- Shows a small see-through window, about 220 by 220 pixels, in the bottom-right
  corner of your main screen. It has no frame, stays on top of other windows
  and never steals focus from what you are typing.
- In it, a white water lily (*Nymphaea alba*) drawn like a Japanese
  cross-stitch chart: a 32 by 32 grid of crisp squares, about 10 colours,
  a faint line between squares, no blur and no gradients.
- The lily blooms in frames, like a flip book:
  it opens over 3 seconds, stays open for 6 seconds, then folds shut over
  4 seconds. In the last second its squares disappear one by one.
- Click the flower and it folds shut early.
- A tray icon (near the clock, you may need to open the "^" arrow) with two items:
  - **Bloom now** plays the animation again.
  - **Quit** closes the app.
- The lily also blooms once when the app starts.
- It follows Windows light or dark mode. In dark mode the same lily glows in night colours:
  moon-white petals, an electric cyan water line, a neon pink heart and yellow stamens.
- Fonts: Kospix (demo version, see `fonts/kospix/Readme.txt`) is in the `fonts` folder, ready for the first piece of text.

Not here yet: Google Calendar, any text in the window, the evening card.

## How to run it

You need Node.js, Rust (with the Microsoft C++ Build Tools) and Git.

```
npm install
npm run tauri dev
```

The first run takes a few minutes while Rust builds the app. After that it starts quickly.
To stop it, use **Quit** in the tray menu.

## Where things are

| File | What it is |
|---|---|
| `src/lily.ts` | The lily: the 10 colours (light and dark sets) and how each frame of the bloom is drawn |
| `src/App.tsx` | The animation (opens, waits, folds, fades) and the click |
| `src/index.css` | Keeps every layer see-through and sharp |
| `src-tauri/src/lib.rs` | The window position, show/hide and the tray menu |
| `src-tauri/tauri.conf.json` | The window settings: see-through, frameless, always on top, not focusable |

## Keeping secrets safe

`.gitignore` blocks `credentials.json`, `token.json`, `.env` files and any `secrets` folder.
Never put those in this project.

