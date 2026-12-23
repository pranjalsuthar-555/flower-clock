# Build and change Peace Out

For developers, or for future me. Back to the [README](../README.md).

- [Change the words](#change-the-words)
- [Build the release](#build-the-release)
- [Turn on Google Calendar for the web edition](#turn-on-google-calendar-for-the-web-edition)
- [Test](#test)
- [Redraw the pictures](#redraw-the-pictures)
- [Where things are](#where-things-are)

## Change the words

Every word the app shows is in `edition/words.txt`, affirmations included. Edit it and build again. The build stops and names the line if something is off. The download and privacy pages keep their words in `edition/release_vercel.py`.

## Build the release

Requires Python 3 with Pillow, Node.js/npm, Rust with the Windows MSVC toolchain, the Windows prerequisites for Tauri and WebView2.

1. Install the frontend dependencies with `npm ci`.
2. Download [Mono Biletik](https://www.behance.net/olgabutyrska) and save it as `fonts/monobiletik/Mono_Biletik-Regular_1_0.woff2`. Its licence allows use in apps but not sharing the file here.
3. Run `powershell -File edition/release_windows.ps1`. The installer is `edition/windows/Peace-Out-Setup.exe`, and the website to upload is `edition/peace-out-release/`.
4. For the web only: `python edition/release.py`, then `python edition/release_vercel.py` (it reuses the last installer). For one local file: `python edition/build.py`, then open `edition/Peace-Out.html`.

## Turn on Google Calendar for the web edition

The web edition needs a Google **client ID**. It is public by design, not a key. Until it is there, the connect button stays hidden.

1. In [Google Cloud Console](https://console.cloud.google.com/), open your project and turn on the **Google Calendar API**.
2. Under Google Auth Platform, create a client of type **Web application**. Add `https://peaceout.pranjalsuthar.com` as an authorised JavaScript origin. No redirect address is needed.
3. Under Data access, add the scopes `calendar.calendarlist.readonly` and `calendar.events.readonly`. Under Audience, add your testers.
4. Put only the client ID (it ends in `.apps.googleusercontent.com`) in `edition/web-client-id.txt`, then build. Never put a client secret or a downloaded JSON file in this project.

## Test

The Windows build runs the Rust tests. The browser tests need Python Playwright with Chromium. After a build, from `edition/`, run each `*_test.py`. `features_test.py` plays Google itself, so it needs no account. There is also a hands-on checklist for the first Windows app in [TESTING.md](../TESTING.md).

## Redraw the pictures

- `python docs/pictures.py` retakes the README pictures from the real app.
- `python edition/og.py` redraws the link preview picture.
- `tools/pixelize` turns a picture into the app's pixel art. See [the history notes](HISTORY.md#making-pictures-toolspixelize).

## Where things are

| Place | What it is |
| --- | --- |
| `edition/words.txt` | Every word in the app |
| `edition/garden.js` | The notebook: Today, Arrange and the flower |
| `edition/people.js` | Who was there, and the Herbarium |
| `edition/peace.js` | Settings, sounds, opening film, daily vibe |
| `edition/tour.js` | The practice tour |
| `edition/google_web.js`, `edition/ics.js` | Google Calendar on the web, calendar files |
| `src-tauri/` | The Windows shell: tray, flower window, Google sign-in |
| `src/` | The earlier app, kept for its flowers and history |

## Keep secrets out

`.gitignore` blocks `credentials.json`, `token.json`, `.env` files and any `secrets` folder. Never put those in this project.
