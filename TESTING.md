# Flower Clock: test checklist

The one list of everything to try **once, together**, after all the features are built.
Tick a box when it works. Write a note beside anything odd.

Legend: `[x]` checked by Claude on this computer (screenshots or automatic tests) · `[ ]` still to do ·
**YOU** = needs you, a real Google account, or real time passing.

## Before you start
- [ ] **YOU** Your Google account is added as a test user (Google Auth Platform → Audience → Test users).
- [ ] **YOU** Make three calendar events starting 12 to 15 minutes from now: "Design review", one you
      **declined**, and one **all-day** event.
- [ ] Run the app: `npm.cmd run tauri dev` (the first run takes a few minutes).

## Step 1: First bloom
- [x] Window is see-through, bottom-right, above the taskbar, never steals the keyboard.
- [x] The flower is crisp squares with a faint grid line, no blur. Light and dark colours both look right.
- [x] The flower opens (3s), stays (6s), closes (4s, last second dissolves square by square).
- [ ] **YOU** Tray icon appears. Right-click: **Bloom now**, **Settings**, **Quit** all work.
- [ ] **YOU** Clicking the flower while it is blooming folds it early.
- [ ] **YOU** Switch Windows between light and dark while the flower is showing: it repaints.

## Step 2: Real meetings
- [ ] **YOU** Settings → "Connect Google Calendar" opens the browser. Pick an account. Click
      Advanced → Continue on the "unverified" warning. It returns to the app.
- [ ] **YOU** After restarting the app, you are still signed in (no new sign-in).
- [ ] **YOU** Add a second Google account. Both show, each with its own calendar list.
- [ ] **YOU** Untick a calendar: its meetings stop blooming. Tick it again: they come back.
- [ ] **YOU** "Design review" blooms the flower about 10 minutes before it starts.
- [ ] **YOU** The declined event and the all-day event do **not** bloom.
- [ ] **YOU** A meeting that is in two of your calendars blooms only once.
- [ ] **YOU** Remove an account: it disappears, and its meetings stop blooming.
- [ ] **YOU** After 7 days in Google "Testing" mode the token expires: you get the small
      "Please sign in again" card; clicking it opens Settings.
- [x] Meeting rules (filters, duplicates, timing) pass 10 automatic tests (`cargo test`).

## Kenzan 1a: the bud
- [x] The growth timing and the time zone line pass automatic tests (`npm.cmd test`, `cargo test`).
- [ ] **YOU** Make a calendar event that starts **11 minutes from now** and wait a minute. A closed bud appears in the corner.
- [ ] **YOU** Over the next minutes it opens a little at a time (6 frames, about 2 minutes each). It is fully open at the start time.
- [ ] **YOU** About 20 seconds after the start it folds and dissolves, and the day's flower comes back.
- [ ] **YOU** Clicks still reach whatever is under the bud.
- [ ] **YOU** Make a second event 11 minutes out and set its time zone (Google Calendar: event, "Time zone") to another city, like Berlin. A small line like "6:00 AM Berlin" shows under the bud, and goes away at the end. An event in your own time zone shows no line.
- [ ] **YOU** The squares look smaller and more stitch-like than before (pale top-left edge, dark gap on the right and bottom).
- [ ] **YOU** "Bloom now" in the tray still plays the short bloom.

## Kenzan 1b: the box after each meeting
- [x] Notes file, waiting boxes, the oldest-first order, the sorting answer reader and the key finder pass automatic tests.
- [x] The simple sorter (12 automatic tests): amounts, decisions, to dos, feelings, guests' names, nothing-found.
- [ ] **YOU** Make a 5 minute calendar event that started 8 minutes ago and ends 2 minutes from now (with a guest if you like).
      About 2 minutes later the flower opens and the box rises under it with the meeting's name.
- [ ] **YOU** Click in the box and write a messy note, for example: "Lena wants the logo by Friday, 800 euros, felt rushed".
      Click a chip: the petals change colour at once. Click it again: the colour goes back.
- [ ] **YOU** Press Enter. The sorted lines appear under the box (Decided, To do, People, Money, Feelings), stay about 5 seconds,
      then the flower folds away. **No API key is needed** for this: the simple rules sort it. Your example should give
      To do "Lena wants the logo by Friday", Money "800 euros" (or "€800"), Feelings "Felt rushed", and Lena under People if she was a guest.
- [ ] **YOU** Write a note the rules do not understand ("The weather was lovely"): it just says Saved. Nothing breaks.
- [ ] **YOU** Press Esc instead of Enter on another meeting: the box hides, the tray menu says "1 note waiting".
      Click it: the box comes back.
- [ ] **YOU** (Optional, only if you ever get an API key) Put `ANTHROPIC_API_KEY=...` in `flower-clock\.env` yourself (never paste it
      into the chat). New notes are then sorted by Claude, and older rule-sorted notes are upgraded within about 10 minutes.
- [ ] **YOU** Two meetings ending together: one box after the other, none lost.
- [ ] **YOU** A meeting that ends while the next one's bud is growing: the box comes first, then the bud returns.
- [ ] **YOU** The last meeting of the day: after its note and sorted lines, the card asks "Anything you promised today?" and
      "What comes first tomorrow?". At your end time the flower closes but no second card appears.
- [ ] **YOU** On a day with no meetings the old closing card still appears at your end time.
- [ ] The notes file is `%APPDATA%\FlowerClock\notes.db`. Nothing is stored in the cloud.

## Kenzan 1c: the vase
- [x] Stems, the second bloom, the 72 season stems, three in a row, the room by hour and season, planting on pins, the three
      guides and the 4-in, 6-out breathing pass automatic tests (`npm.cmd test`, `cargo test`).
- [x] Checked in the real app on a throwaway data folder: the vase opens from the app, shows the room, the fonts, the guides and
      the tray; dragging three flowers onto the kenzan plants them on pins and saves the arrangement; a click in the middle of the
      resting flower opens the vase, and a click in the empty corner of its window does not.
- [ ] **YOU** Tray menu: **Arrange** opens the vase. Opening it twice does not make two windows.
- [ ] **YOU** After 3 test meetings have ended (write or skip their notes), the vase shows 3 flowers plus one more, this
      micro-season's own, in the tray.
- [ ] **YOU** Hold a flower by its head, drag it onto the kenzan and let go. Its stem stands on a pin and the head stays where
      you let go. Move it again: it follows. Let go over the tray (the bottom strip): it goes back to waiting.
- [ ] **YOU** Three faint guides show where the tallest, a leaning one and a short one in front belong. Put a head near one: it fills in softly.
      Put a head somewhere else: nothing complains. No score, no red, no "wrong".
- [ ] **YOU** Time yourself: arranging 3 stems takes well under a minute.
- [ ] **YOU** A soft light around the bowl grows in 4 steps (4 seconds) and shrinks in 4 steps (6 seconds), over and over, and the words
      "breathe in" and "breathe out" change with it. Nothing else moves quickly.
- [ ] **YOU** The room matches the time of day (cream wall and a low sun in the morning, a night sky and a moon in the evening), and the
      window shows spring, summer, autumn or winter. Today (December) it should show a bare branch and snow.
- [ ] **YOU** The top of the window shows today's micro-season in Japanese and English (same as on the pressed card).
- [ ] **YOU** A flower's petals have the colour of the feeling chip you chose for that meeting. A meeting with no chip keeps the flower's own colours.
- [ ] **YOU** After 5 meetings at hours that share a flower (most hours give the water lily), the stems of that kind grow a second small bloom.
- [ ] **YOU** Close the vase and open it again the same day: your arrangement is still there. Next day it starts empty.
- [ ] **YOU** "Start again" takes every flower back to the tray.
- [ ] **YOU** Switch Windows between light and dark with the vase open: the room repaints in the other colours.
- [ ] **YOU** Click the middle of the flower in the corner: the vase opens. Click the very corner of that little window, or the
      taskbar or a scroll bar behind it: your click reaches whatever is underneath, as before.
- [ ] **YOU** Three meetings in a row (each starting within 20 minutes of the last one ending): after the third note is saved and its lines have
      shown, the box asks "Arrange for a minute?". **Arrange** folds the flower and opens the vase. **Not now** just folds it.
      **Not for me** folds it and the question never comes back. The last meeting of the day goes on to the evening questions instead.
- [ ] The flower still blooms, buds, and takes notes as before (1a and 1b above still pass).

## Kenzan 1d: the herbarium
- [x] Pages by day, the Friday week page, search (person, word, drawer, mixed), "last time" lines, the gentle default arrangement and
      the pressed picture pass automatic tests (`npm.cmd test`, `cargo test`).
- [ ] **YOU** Have 2 or 3 meetings today with notes, then wait for your end time (or end the last meeting). A picture
      `herbarium-<today>.png` appears in Pictures\Flower Clock. Open it: the arrangement sits off-centre with empty space, the date and
      micro-season are there, and **no meeting name or note text is anywhere on it**.
- [ ] **YOU** Tray menu: **Herbarium** opens a window. Opening it twice does not make two windows. Today's page shows the arrangement and each stem
      labelled with its meeting, time and sorted lines. A meeting with no note says so.
- [ ] **YOU** If you never opened the vase, the pressed day still has the stems set down (first three on the guides).
- [ ] **YOU** Search "Lena" (a guest you have had): their meetings appear, newest first. Search "invoice": notes with that word. Search "To do":
      every To do line. Search "to do lena": only their To do lines. Search nonsense: it says nothing found.
- [ ] **YOU** On Friday (or any day after), a week page sits above that Friday's page and shows Monday to Friday plus the week's Decided and To do lines.
- [ ] **YOU** Before a meeting with someone you have met before, a small "last time" note sits under the bud with their 2 newest Decided and To do
      lines. Clicking it opens the herbarium on that person's notes. With someone new, there is no note. Clicks elsewhere still pass through.
- [ ] The flower, the box and the vase still work as before (1a, 1b, 1c above).

## Kenzan 1e: the flower clock and money
- [x] Time zones from a city, open and closed hours, the hover line, the picked time, the paste line, amounts in text, conversion and
      the once-a-day rates with the offline fallback pass automatic tests (`npm.cmd test`).
- [x] Checked in the real app on a throwaway data folder: Settings shows the people, the Flower clock draws the ring and flowers,
      hover and picked-time lines are right, Copy line fills the clipboard, Convert uses live Frankfurter rates, and the herbarium shows
      home-currency amounts.
- [ ] **YOU** Settings: add a person with a name and a city (try Berlin, then Mumbai, then something odd like "Atlantis"). The odd one says it
      does not know the city and lets you pick a time zone. You cannot add a 6th person. Remove works.
- [ ] **YOU** Tray menu: **Flower clock** opens a window with a ring of 24 hours. Each person is a flower on the ring. A flower is open in
      their working hours (9 to 6 unless you changed it) and a closed bud at night.
- [ ] **YOU** Hover a flower (or its row in the list): a line like "Lena, Berlin: 12:00 noon now, closes at 10:30 PM your time" appears.
- [ ] **YOU** Pick a time: the ring and the list show that time for everyone and mark closed flowers "closed". **Now** goes back to the present.
      **Copy line**, then paste in a chat: "4:30 PM India = 12:00 noon Berlin, ..." (your own place is named by your city's country if you chose one in "Your day").
- [ ] **YOU** Settings > Your home currency: choose one. Write a note with "€800", "USD 1,200" and "¥50,000". After saving, the sorted lines show each amount
      with the same amount in your currency in small text. The same in the herbarium. Change the currency and it follows.
- [ ] **YOU** Turn the internet off and restart the app: amounts still convert, and show "(rates 11 Dec)" (the date of the last saved rates). On the very first
      run with no internet and no saved rates, amounts simply show without a conversion.
- [ ] **YOU** Tray menu: **Convert** opens a small window. Type 100 and pick a currency: it shows the sum in your home currency and the rate date.
      Typing "¥50,000" picks yen by itself.
- [ ] The flower, the box, the vase and the herbarium still work as before (1a to 1d above).

## Restyle step 3: tools/pixelize
- [x] Automatic tests: `python -m unittest discover -s tools/pixelize` (only the 7 colours come out, whole-number scale with crisp square blocks, dots repeat every 4 pixels, transparent stays transparent, same picture gives the same result).
- [ ] **YOU** Run `python tools/pixelize/pixelize.py references/sky.png --grid 128 --scale 8` and open `assets/sky.png`. It is cobalt blue and white dots like your reference, bigger and bolder. Try `--grid 192 --scale 5` for finer dots.

## Step 3: Your whole day
Settings
- [ ] Settings has a **Your day** section: start, end, name, "What truly relaxes you?" ticks, own words,
      people, city (a list), age range (can skip). Changes save by themselves.
- [ ] Close and reopen Settings: everything you typed is still there.
- [ ] Start time after end time shows "Your day needs to start before it ends" and is not saved.
- [ ] The Settings window does not pop up by itself on every start (only the very first time).

The flower through the day
- [ ] Before the start time: nothing on screen.
- [ ] At the start time: the flower of that hour opens (6:30 hawksbeard, 7 water lily,
      9 scarlet pimpernel, 10 ice plant). A later start picks the latest flower before it.
- [ ] Through the day the flower stays, and its petals close a little as the day runs out.
- [ ] The flower never blocks clicks on whatever is underneath it.
- [ ] A meeting bloom plays on top, then the day's flower comes back.
- [ ] At the end time the flower slowly closes (water lily 5pm, Iceland poppy 7pm, orange day lily 8pm;
      an end between them takes the nearest, a tie takes the later one).
- [ ] If the day ends within an hour of sunset in your city, the closing flower's colours turn a
      little warmer. If it ends far from sunset, they don't.
- [ ] If you keep working after the end time: the flower stays closed and a bit dim. No sound.
- [ ] Start the app after your end time: it shows the closed flower (and the evening card if you have
      not finished tonight's).

The evening card
- [ ] It appears in the corner after the flower closes: "Anything you promised today?"
- [ ] You can click into the box and type (the first click may need to be on the box itself).
      Typing works, and your other windows get their keyboard back afterwards.
- [ ] "Skip" works on both questions. "Next" saves what you typed.
- [ ] "What comes first tomorrow?" follows.
- [ ] One idea appears, written as an invitation. It uses a name from your "people" box in some ideas.
- [ ] **Another idea** shows a different one each time. **More like this** and **Not for me** also
      show a new one. After a few "Not for me" taps on a kind, that kind appears less.
- [ ] "Not for me" on an idea means you never see that exact idea again.
- [ ] **Good night** closes the card. The flower stays, closed. The card does not come back that day.
- [ ] Your answers are saved in `%APPDATA%\FlowerClock\day.json` (check the file: only what you typed).
- [ ] If a meeting bloom is due while the evening card is open, the card is not interrupted
      (known choice: that bloom is skipped).

Not finished yet (waiting for you)
- [ ] **YOU** Paste your list of evening ideas for your city (Mumbai, Tokyo...). They go in
      `src/cityIdeas.ts`. Until then, the city is only used for sunset.
- The age range is saved but nothing uses it yet.

Automatic tests
- [x] `npm.cmd test`: times, opening/closing flowers, sunset glow, the day clock, ideas, the 72 seasons (23 tests).

## Step 4: The pressed flower card
- [x] A card is drawn when you finish the two evening questions, and saved as
      `Pictures\Flower Clock\flower-clock-YYYY-MM-DD.png` (1080 x 1350). (Checked on a test day.)
- [x] "Copy card" puts the picture on the clipboard (checked: a 1080 x 1350 image was there).
- [x] Every one of the 72 Japanese names can be printed by the font (checked by a script).
- [ ] Open the saved card. It looks like a herbarium page: cream paper with a faint grid, the flower
      off-centre with empty space around it, the Latin name in italic, the English name underneath.
- [ ] It shows the right flower for your end time, with the warm sunset glow on days that end near sunset.
- [ ] "Opened" and "closed" show the real times the flower opened and began to close
      (if the app was not running then, your Settings times are used instead).
- [ ] "N meetings" matches the meetings that really bloomed that day, and **no meeting title** appears.
      (A meeting is counted when its bloom happens. If you restart the app inside the 10 minutes
      before a meeting, that one may be counted twice.)
- [ ] Your promise is printed. With no promise, that line is simply missing.
- [ ] At the bottom is today's micro-season in Japanese and English
      (12 Dec: 熊蟄穴, "Bears start hibernating in their dens").
- [ ] **YOU** Paste the copied card into a chat or an Instagram / Pinterest post: it arrives as a picture.
- [ ] **YOU** Check `src/seasons.ts` (the 72 names and start dates) against a source you trust.
      Three names (黄鶯睍睆, 雉始雊, 鱖魚群) print in hiragana because the font lacks those kanji.
- [ ] Save two evenings on two different days: two files, no overwriting. Same day twice: one file, replaced.

## Whole-app checks
- [ ] **YOU** Leave the app running for a whole real day. No crash, no growing memory, no stray window.
- [ ] **YOU** Restart the computer: the app is not expected to start by itself yet (not built).
- [ ] No Google keys, tokens or meeting titles appear in any file in `flower-clock/` or in `git status`.

## Restyle step 4: water lily (6 growth stages)
- [x] Automatic tests: `python -m unittest discover -s tools/pixelize` (18 tests: also dots from our colours only, no stray blue or green on flowers, `--fit` keeps a small picture small).
- [ ] **YOU** Open `src/assets/flowers/lily-1-120x3.png` to `lily-6-120x3.png` one after another. The flower grows from a closed bud to fully open, with a navy outline, hot pink tips fading into pale pink through square dots, and a see-through background. Put them on a blue, white or cream page to check the outline.
- [ ] Automatic tests: `npm.cmd test` (widget.test.ts: sizes are 280, 360, 440; every set is a whole number of squares; every lily stage has a picture in every set).
- [ ] **YOU** Run the app (`npm.cmd run tauri dev`), then right-click the tray and choose Bloom now. The window is 360 by 360 and the lily opens. Open Settings, change "How big is the flower?" to Small and Large, and Bloom now again: the flower is 280 or 440 wide. Pixels stay sharp squares.
- [ ] **YOU** Make a test meeting 11 minutes away. The bud grows through the 6 pictures (only for hours other than 9 and 10, the other flowers have no pictures yet).
- [ ] Known for now: the other 5 flowers still look like the old letter charts, and the sunset glow and feeling colours on the lily are simple (they get redone with the colours step).

## Restyle step 5: two fonts and seven colours on every screen
- [x] Automatic tests: `npm.cmd test` (palette.test.ts: only the 7 colours, no dark set, dots follow the Bayer pattern; feelings and sunset glow are dots of our colours).
- [ ] **YOU** Open every window: the flower, Settings, the vase (Arrange), the herbarium, the flower clock and Convert. Check: only Mono Biletik (pixel titles, times, buttons) and Limkin Pixel (sentences); only cream, white, cobalt, sakura, hot pink, navy and leaf green; no grey shadows, no soft edges, no blurry lines.
- [ ] **YOU** Switch Windows to dark mode (Settings, Personalisation, Colours). The app looks exactly the same: there is no dark set any more.
- [ ] **YOU** In the note box, click each feeling chip: the flower's petals get square dots of one colour (calm = blue, glad = white, tired = a few dark dots, worried = more, stuck = heavy blue, fired up = hot pink).
- [ ] **YOU** Write "INR 5,000" or "EUR 800" in a note: the money line shows rupees as "INR 80,000" (no font has the rupee sign).
- [ ] Known for now: the Japanese season name is hidden (it needs a third font, which comes in Stage 5), and the five old flowers still use their letter drawings in the 7 colours.

