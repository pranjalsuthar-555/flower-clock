# Peace Out

**A free desktop companion for intentional meetings.** A water lily opens before a meeting, a locally stored thought returns before the next conversation with the same people, and each meeting becomes part of a botanical herbarium.

- [Try the web app](https://peaceout.pranjalsuthar.com)
- [Download the Windows x64 beta](https://peaceout.pranjalsuthar.com/download)
- [Pranjal Suthar](https://www.linkedin.com/in/sutharpranjal/) · work@pranjalsuthar.com

## Current release (0.1.1)

The desktop and web editions share the notebook in `edition/`. Both take meetings you add yourself, calendar files (Google, Outlook and Apple, with named time zones and 30 days of repeating meetings) and read-only Google Calendar. Notes, guests and preferences stay on the device. Settings can save a copy of your notes and bring it back. The Windows app can start with Windows. Its setup is not signed yet.

### Turn on Google Calendar for the web edition

The web edition needs a Google **client ID**. It is public by design, not a key. Until it is there, the connect button stays hidden.

1. In [Google Cloud Console](https://console.cloud.google.com/), open your project and turn on the **Google Calendar API**.
2. Under Google Auth Platform, create a client of type **Web application**. Add `https://peaceout.pranjalsuthar.com` as an authorised JavaScript origin. No redirect address is needed.
3. Under Data access, add the scopes `calendar.calendarlist.readonly` and `calendar.events.readonly`. Under Audience, add your testers.
4. Put only the client ID (it ends in `.apps.googleusercontent.com`) in `edition/web-client-id.txt`, then build. Never put a client secret or a downloaded JSON file in this project.

### Build the release

Requires Python 3 with Pillow, Node.js/npm, Rust with the Windows MSVC toolchain, the Windows prerequisites for Tauri and WebView2.

1. Install the frontend dependencies with `npm ci`.
2. Download [Mono Biletik](https://www.behance.net/olgabutyrska) and save it as `fonts/monobiletik/Mono_Biletik-Regular_1_0.woff2`. Its licence allows use in apps but not sharing the file here.
3. Run `powershell -File edition/release_windows.ps1`. The installer is `edition/windows/Peace-Out-Setup.exe`, and the website to upload is `edition/peace-out-release/`.
4. For the web only: `python edition/release.py`, then `python edition/release_vercel.py` (it reuses the last installer). For one local file: `python edition/build.py`, then open `edition/Peace-Out.html`.

`edition/og.py` redraws the link preview picture.

### Test

The Windows build runs the Rust tests. The browser tests need Python Playwright with Chromium. After a build, from `edition/`, run each `*_test.py`. `features_test.py` plays Google itself, so it needs no account.

The original Flower Clock development notes follow for context.

---

# Flower Clock (earlier development notes)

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
- Meetings (milestone 2): connect one or more Google accounts in the Setup window, tick the
  calendars that count, and 10 minutes before each meeting a flower blooms for the hour it starts:
  scarlet pimpernel at 9, ice plant at 10, water lily for other hours.
  All-day events, declined or cancelled meetings, focus time and out-of-office are skipped.
  Calendar access is read-only. The meeting's title, end time and the other guests' names are read for the
  note box below (see "The box after each meeting"); they are kept only in the notes file on this computer.
- The bud (Kenzan step 1a): 10 minutes before a meeting, a closed bud of that hour's flower appears in the corner
  and grows one frame at a time, by the real clock. It is fully open when the meeting starts, stays open 20 seconds,
  then folds away. Clicks pass through it. If the meeting was made in a different time zone from yours, a small line
  under the bud shows its clock, like "6:00 AM Berlin". "Bloom now" in the tray still plays the short test bloom.
- (Old: the squares used to have stitch lines. Step 1g removed them: the flower is now a dithered picture.)
- If a Google sign-in runs out, a small "Please sign in again" card appears; click it to open Setup.
- Look (Step 1g): there is no dark mode any more. Every screen uses only 7 colours (cobalt, white, cream,
  sakura, hot pink, deep navy, and leaf green for leaves) and 2 fonts (Mono Biletik for titles, times, buttons
  and amounts; Limkin Pixel for everything else). Light, feelings and sunset glow are made of dots in a
  Bayer 4 by 4 pattern, never new colours.

- Your whole day (milestone 3): Settings has a "Your day" section (start and end time, name, what
  relaxes you, people for the evenings, your city from a list, an optional age range). It is all
  saved on this computer only, in `%APPDATA%\FlowerClock`.
  At your start time the flower of that hour opens (pink hawksbeard 6:30, white water lily 7,
  scarlet pimpernel 9, ice plant 10) and stays on screen all day; its petals show how much of the
  day is left. At your end time the flower of that hour slowly closes (water lily 5pm, Iceland
  poppy 7pm, orange day lily 8pm), warmer in colour when your day ends near sunset
  (worked out offline with SunCalc). Then a small card asks "Anything you promised today?" and
  "What comes first tomorrow?" (both skippable) and offers one warm off-screen idea, with
  "Another idea", "More like this" and "Not for me". After your end time the flower stays closed
  and a little dim. No sound anywhere.
- City-specific evening ideas go in `src/cityIdeas.ts` (empty until you paste them in).

- The pressed flower card (milestone 4): after your two evening answers, a picture is drawn like a
  herbarium page (cream paper with a faint grid, the flower off-centre like ikebana, its Latin and
  English name, when it opened and closed, how many meetings, your promise, and today's Japanese
  micro-season in English; the Japanese line is hidden until a third font arrives in Stage 5). It is saved in `Pictures\Flower Clock`, and "Copy card"
  puts it on the clipboard. Meeting titles never appear. The 72 micro-seasons are in `src/seasons.ts`.

- The box after each meeting (Kenzan step 1b): when a meeting ends, the meeting's flower stands open and a small
  pixel box rises under it: "What's in your head about [meeting]?" Enter saves, Esc hides it for later (the tray then
  says "1 note waiting"; click it to open the box again). Six chips say how it felt (calm, glad, tired, worried,
  stuck, fired up) and the flower's petals take that colour. The note is saved in `%APPDATA%\FlowerClock\notes.db`
  (SQLite, on this computer only) with the meeting's name, time and the other guests' names.
  The note is sorted at once into five drawers (Decided, To do, People, Money, Feelings) by simple rules: no AI,
  no internet, no key, nothing leaves the computer (`src-tauri/src/sorter.rs`). It spots amounts like €800 or
  USD 1,200, "agreed" and "decided", "need to" and "by Friday", feeling words, and the meeting's guests. A line it does
  not recognise is not shown, but is still saved word for word. The sorted lines show for 5 seconds, then the flower folds away.
  **Optional AI upgrade:** with a Claude API key (below), the text of the note, and only that, is sent to a small,
  low-cost Claude model for a better sort. Notes sorted by the rules are re-sorted by the AI later (every 10 minutes)
  when a key and internet work. Without a key, nothing is ever sent anywhere.
  The last meeting of the day carries the end-of-day questions: after its note, the same box goes on to
  "Anything you promised today?" and "What comes first tomorrow?". On a day with no meeting box (or if you hid
  the last one), the old closing card still appears at your end time.
  **The API key (optional):** put `ANTHROPIC_API_KEY=your-key` in a file called `.env` in the `flower-clock` folder (or in
  `%APPDATA%\FlowerClock\.env`). Git ignores it. Never paste the key anywhere else.

- The vase (Kenzan step 1c): every meeting that has ended today is a stem. Open the vase from the tray item
  **Arrange**, or by clicking the flower while it just sits in the corner (only the middle of the flower catches the click;
  everywhere else clicks still pass through). The vase is a normal window with a shallow bowl, a kenzan (pin holder) in it,
  and today's stems waiting in a tray. Hold a flower by its head and let go where you want it: its foot settles on a pin.
  Three faint guides show the lines of ikebana: **shin** (heaven, the tallest), **soe** (human, a middle one leaning out) and
  **hikae** (earth, a short one in front). A guide fills in softly when a head is near it. There is never a score or a wrong
  place; letting go over the tray puts a flower back, and "Start again" empties the bowl.
  While you arrange, the room slows down: a soft light around the bowl breathes 4 seconds in and 6 seconds out, in steps.
  The room follows the hour (morning, noon, sunset by the real sunset of your city, night), the sunset glow, and the Japanese
  micro-season of the day (its name at the top, and spring, summer, autumn or winter in the window).
  The flowers change over time: petals keep the colour of their feeling chip; a kind of flower you have had 5 or more meetings
  with grows a second bloom; and every one of the 72 micro-seasons brings one stem of its own (always the last flower in the
  tray, so even a day with no meetings has something to arrange). The tray holds the newest 7 meetings and the season's stem.
  Each day's arrangement is kept for 30 days in `%APPDATA%\FlowerClock\vase.json` (on this computer only), ready for the herbarium.
  After the third meeting in a row (gaps under 20 minutes, and not the last of the day) the note box asks
  "Arrange for a minute?" with **Arrange**, **Not now** and **Not for me** (which hides the question for good).

- The herbarium (Kenzan step 1d): at your end time (or when the last meeting of the day ends) today's vase is pressed into a
  herbarium page. If you never arranged it, the stems are set down gently (the first three on the three guides). Nothing is
  asked. The pressed picture keeps the arrangement off-centre with plenty of empty space, the date, the micro-season, and the number of
  meetings. **A share-safe image is saved to Pictures\Flower Clock as `herbarium-YYYY-MM-DD.png`: it holds no meeting names and no notes**
  (the picture is drawn from only the date, the count and the flowers, so it cannot leak them).
  Open the herbarium from the tray item **Herbarium**: pages by day, newest first, each with the arrangement and every stem labelled
  with its meeting, time and sorted notes. The search box finds notes by person, word or drawer ("Lena", "invoice", "To do",
  or mixed like "to do lena"). From Friday on, a **week page** sits above that Friday and shows the whole week, Monday to Friday, with the
  week's Decided and To do lines.
  Before a meeting with someone you have met before, the bud carries a tiny **last time** note: the 2 newest Decided and To do lines with
  that person. Click it and the herbarium opens on their notes. The look of the herbarium is a first draft.

- Linnaeus's flower clock and money (Kenzan step 1e). In **Settings > People and places you work with** you can add up to 5 people,
  each with a name and a city (and working hours, 9 to 6 unless you change them). The city's time zone comes from the computer's own
  time zone data: no web service. If a city is not recognised you pick its time zone from the computer's list.
  Tray > **Flower clock** opens a pixel ring of 24 hours (your time, noon at the top). Each person is a flower: open during their
  working hours, a closed bud at night. Hover a flower to read, for example, "Lena, Berlin: 12:00 noon now, closes at 10:30 PM your time".
  Pick a time and the ring and the list show it for everyone, with each closed flower marked "closed". **Copy line** puts a line like
  "4:30 PM India = 12:00 noon Berlin, 6:00 AM New York" on the clipboard.
  Money: any amount in a note (€800, USD 1,200, ¥50,000, 800 euros) gets the same amount in your home currency next to it, in small text
  (in the note box, the herbarium and the "last time" note). You choose the home currency in Settings. Rates come from the free
  Frankfurter service (no key), fetched once a day and saved in `%APPDATA%\FlowerClock\rates.json`. With no internet the last saved rates
  are used and their date is shown. Tray > **Convert** is a quick sum: type an amount (or "¥50,000") and see it in your home currency.
  Your people and home currency are saved in `%APPDATA%\FlowerClock\world.json`.

Not here yet: starting with Windows.

Everything still to try is in `TESTING.md`. Run the automatic tests with `npm.cmd test`.

## How to run it

You need Node.js, Rust (with the Microsoft C++ Build Tools) and Git.

```
npm install
npm run tauri dev
```

The first run takes a few minutes while Rust builds the app. After that it starts quickly.
To stop it, use **Quit** in the tray menu.

## Google setup (one time, for development)

The Google key file is NOT in this project. Save it as
`%APPDATA%\FlowerClock\google_client.json` (a "Desktop app" OAuth client from Google Cloud Console).
Each account's sign-in is kept in the Windows Credential Manager. Settings (which accounts and
calendars) are in `%APPDATA%\FlowerClock\settings.json`. None of this is ever in git.

To check the meeting rules without Google: `cd src-tauri` then `cargo test`.

## Where things are

| File | What it is |
|---|---|
| `src/pixel.ts` | The 7 colours, the Bayer dots (`dotted`, `resolveColour`) and the shared drawing tools |
| `src/lily.ts`, `pimpernel.ts`, `iceplant.ts` | The three flowers, each drawn frame by frame |
| `src/NoteBox.tsx`, `notes.ts`, `feelings.ts` | The note box, how the page talks to the notes file, the six feelings and their petal colours |
| `src-tauri/src/notes.rs` | The notes file (SQLite), the optional Claude sort, the tray "notes waiting" line |
| `src-tauri/src/sorter.rs` | The simple rules that sort a note into the five drawers (no AI) |
| `src/bud.ts` | How the bud grows (which frame, when) and the time zone line |
| `src/Vase.tsx`, `vaseShape.ts`, `vaseScene.ts`, `stems.ts` | The vase window, its measurements (pins, guides, breathing), the picture of the room, and what each stem looks like |
| `src/Herbarium.tsx`, `herbariumPages.ts`, `pressed.ts` | The herbarium window, its pages, the Friday week page, search and "last time" logic, and how a pressed arrangement is drawn |
| `src/FlowerClock.tsx`, `ring.ts`, `zones.ts` | The Flower clock window, the shape of its ring, and the time zone logic (all from the computer's own time zone data) |
| `src/money.ts`, `Amounts.tsx`, `Convert.tsx`, `WorkWith.tsx` | Finding amounts in notes, the once-a-day Frankfurter rates, the Convert window and the people / currency part of Settings |
| `src/flowers.ts` | The flower list, and which hour gets which flower |
| `src/Setup.tsx`, `setup.css` | The Setup window: connect Google, pick calendars |
| `src/fonts.css` | The two fonts and their jobs |
| `src-tauri/src/google.rs` | Google sign-in and reading the calendar |
| `src-tauri/src/meetings.rs` | Which events count, and the 10-minute clock |
| `src-tauri/src/store.rs` | The small settings file |
| `src/App.tsx` | The animation (opens, waits, folds, fades) and the click |
| `src/index.css` | Keeps every layer see-through and sharp |
| `src-tauri/src/lib.rs` | The window position, show/hide and the tray menu |
| `src-tauri/tauri.conf.json` | The window settings: see-through, frameless, always on top, not focusable |

## Making pictures (tools/pixelize)
`tools/pixelize/pixelize.py` turns any picture into Kenzan pixel art: it shrinks the picture to a grid you choose, gives every pixel one of the 7 colours with a Bayer 4 by 4 dither (like a halftone print), scales it back up with crisp square pixels and saves a PNG in `assets/`. Example: `python tools/pixelize/pixelize.py references/sky.png --grid 128 --scale 8`. It needs Python with Pillow and numpy.

## Keeping secrets safe

`.gitignore` blocks `credentials.json`, `token.json`, `.env` files and any `secrets` folder.
Never put those in this project.

**Flowers (sticker mode).** Add `--flat` to cut out a white background and keep outlines solid navy: `python tools/pixelize/pixelize.py references/generated/lily-nb-raw.jpg --flat --grid 120 --scale 3 --fit 0.9 --out src/assets/flowers/lily-6.png`. Colour changes inside a petal become Bayer dots (`--shade 0` for flat colour, `--shade 2` for wider dots). `--fit` is how much of the frame the flower fills (0.2 to 1), so a bud stays small and grows. Blue and green are blocked unless you add `--blue` or `--green`.

**Water lily growth pictures.** `src/assets/flowers/lily-1-<grid>x<scale>.png` (closed bud) to `lily-6-...` (fully open). The flower window is Small 280, Medium 360 or Large 440 points (Settings, "How big is the flower?", default Medium). Every pixel is a whole-number square, so each size has one set of pictures per Windows screen scale (100, 125, 150, 200 percent), like `lily-6-150x3.png` for Medium at 125 percent. `python tools/pixelize/make_flowers.py` redraws all 72 from the raw AI pictures in `references/generated` (not in git), with no credits. The other five flowers still use their old letter charts until their pictures are made.

