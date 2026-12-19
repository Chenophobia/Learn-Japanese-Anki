# Feature inventory: what the React version must keep

Taken from the SvelteKit app on `main` (commit aa73af4, 2026-12-14). Every line is a behaviour a user or the operator can observe. Each one names the ticket that rebuilds it. A line marked **groundwork** was carried over before any ticket ran, with its tests.

## Data and scheduling (groundwork)

- One SQLite file, `$DATA_DIR/app.db`, same schema and the same Drizzle migration, so the database on the Mac mini opens unchanged. Checked by opening a database made by the SvelteKit app.
- Rollback-journal mode, `synchronous=FULL`, a 5 s busy timeout, foreign keys on. No `-wal` or `-shm` files.
- The curriculum seeds once into an empty database: 11 chapters, 50 units, 667 cards. Chapter and unit titles resync on every boot without touching progress. A shape change logs a warning that names `npm run reseed`.
- FSRS scheduling with fuzz (ts-fsrs). Again, Hard, Good and Easy, each previewed with its next interval (`<1m`, `10m`, `3h`, `4d`, `1.5mo`, `2y`).
- Queue order: due reviews first, oldest due first. Then new cards from the current unit, in card order, under the unit's daily cap. The cap is per user per UTC day, counted across units.
- Mature means Review state with stability of 21 days or more.
- Stats: learned, mature, young, streak (consecutive UTC days, ending today or yesterday), retention (Review-state reviews not rated Again), due today, due tomorrow, reviews per day for the heatmap window.

## Accounts (LJ-1)

- No sign-up page. The operator creates accounts with `npm run create-user` and resets passwords with `npm run set-password`, both reading the username and password from environment variables (groundwork; scripts checked against an old database).
- Sign-in page at `/login`: username, password, "Keep me signed in on this device". A wrong username or password shows "Incorrect username or password." and keeps the username typed in.
- A session is a random 32-byte id in an http-only, SameSite=Lax cookie named `session`, Secure in production. It lasts a day, or a year when "keep me signed in" is ticked. Expired sessions are deleted on use.
- Every page except `/login` needs a session. Without one, the browser is sent to `/login?next=<the page and its query string>`, and after signing in it lands back there. `next` only accepts a same-site path: no `//host`, no `/\host`, no control characters.
- Visiting `/login` while signed in goes to `/`.
- A stale or unknown session cookie is cleared.
- Sign out (a button in the header) deletes the session server-side, clears the cookie and goes to `/login`.
- Requests that change something must come from the app's own origin, the way SvelteKit's form actions did.

## The app shell (LJ-2)

- A sticky header with Map, Study, Practice and Stats. The current page is bold with an accent bar under it (a separate bar, not a bottom border, for Safari). It still fits on one line at 320px wide.
- A theme toggle, sun and moon icons that swap with a rotation. The choice is stored in a `theme` cookie for a year and painted on the very first byte of HTML, so a reload never flashes the wrong theme. The `theme-color` meta follows it (`#f6f7f8` light, `#14171c` dark).
- Home-screen install: icons, `site.webmanifest`, apple touch icon, the title "Japanese" on the home screen, standalone mode (groundwork serves these; LJ-2 keeps them).
- Coming back to the tab (it was hidden, or restored from the back-forward cache) reloads the page's data, so another device's progress shows up. It does not reload while a rating is being sent or while an answer is showing unrated.
- Page titles: "Course map", "Study", "Your progress", and the sign-in page.
- Every per-user response is `Cache-Control: no-store`.
- `prefers-reduced-motion` turns every animation into an instant change, never a missing one.

## Course map, `/` (LJ-3)

- Heading "Course map" and "N due now · M new available", the numbers rolling to new values. When every unit is done: "Every unit is done — nice work."
- A "Start studying" button to `/study`.
- Chapters grouped under track headings: Alphabet, Kanji, Vocabulary, Grammar.
- Each chapter is a disclosure with a large faded number (01, 02, …), its title, introduced/total and a progress bar. The chapter holding the current unit is open and outlined in accent; when the course is complete, the last chapter is open.
- Inside, every unit on a vertical path: a dot (done, current with a breathing ring, or locked), connector lines that draw downward on load and turn accent after a done unit, the unit kind, title, a "Current" pill, introduced/total and "N mature". Screen readers hear Done, Locked or the current step.

## Study, `/study` (LJ-4)

- The unit title, a "New" pill for a first-time card, and "N due · M new" rolling.
- A card that flips in 3D to show the answer. Front and back by kind: kana (character; romaji and mnemonic), kanji (character; meaning, reading, example word), vocab (word; reading, meaning, example sentence), grammar (pattern; meaning, example). The hidden face is inert and hidden from screen readers. The card keeps its height while flipping.
- Turned kanji and vocab cards also show Hepburn romaji (`lang="ja-Latn"`), derived in the browser from the reading and nothing stored, smaller and muted under the reading (LJA-9).
- "Show answer (space)". Then four buttons, Again, Hard, Good, Easy, coloured, each with its interval, in a bar pinned to the bottom (safe-area aware).
- Keyboard: space reveals, 1 to 4 rate after reveal. Ignored while typing in a field, with a modifier key, or on key repeat.
- A rating can't be sent twice. The server only accepts a rating for the card it would serve right now; otherwise it answers "That card already moved on — showing your current card." and the page shows the right card.
- The next card slides in as the old one slides out (200 ms each way).
- When nothing is left: "Every card, learned" (curriculum finished), "Next card at <time in the viewer's time zone>" (a learning card comes due later today) or "Done for now", each with a link back to the map.
- Tapping the card itself reveals it, same as "Show answer" and Space (LJA-6). The turned card plays a recorded voice once (a speaker button beside the reading replays it; so does R); a speaker toggle near the due/new counts turns automatic playing on and off and remembers the choice across a reload. A card with no recording, or one whose recording fails to load, just hides the speaker button. A small "Voice: VOICEVOX — <name>" credit shows under the card once a voice is configured.

## Practice, `/practice` (LJA-8)

- Shows one card at a time from every card the user has already met in Study (has a `user_cards` row), picked at random; the card turns, plays its recording, and shares the sound on/off choice exactly as Study does. Never shows a card from another user or one never met.
- Once turned, "Show answer" is replaced by "Next" (also Space or Enter) and a plainer "Again soon" — no colours borrowed from the rating buttons.
- "Next" shows every card in the current filter once, in random order, before any repeats, then reshuffles and continues without end; the same card never repeats back-to-back unless it is the only one. "Again soon" also advances, and puts the current card back four to six cards later (or as late as the remaining order allows) — remembered only until the page is left.
- Filters All, Kana, Kanji, Vocab, Grammar restrict the pool; a kind with no learned cards is disabled. The choice lives in `?kind=` and survives a reload. The page shows how many cards are in the current selection.
- A quiet line under the card says practice doesn't change the review schedule — it is read-only: the data request only ever selects, never writes, so `user_cards` and `review_logs` are untouched no matter how much is practised.
- Coming back to the tab never reshuffles or swaps the card on screen — unlike Study, Practice does not reload its data on visibility change.
- No cards learned yet: a short message and a link to `/study`.

## Stats, `/stats` (LJ-5)

- "Your progress" and "N cards learned so far", or an empty-state line before the first review.
- Two large tiles: day streak (with "Study today to start one", "First day — keep it up" or "days running") and retention (a percentage, or "—" with "Not enough graduated reviews yet").
- Five small tiles: Learned, Mature, Young, Due today, Due tomorrow.
- A year heatmap, 53 weeks of UTC days ending on the Saturday after today. Four shades of the accent plus empty, Mon/Wed/Fri labels, month labels that never overlap, today ringed, a Less/More legend. It scrolls sideways on a phone and starts scrolled to today. Screen readers get a total and one line per active day.
- "By chapter": each chapter with a three-part bar (mature, young, not started), introduced/total and mature count; chapters you've started open to show their started units the same way; untouched chapters say "No cards started in this chapter yet."

## Operating it (groundwork)

- `docker compose up -d --build` builds and runs it on `127.0.0.1:3001` with `./data` mounted at `/app/data`.
- CI on `main` builds the `linux/arm64` image and pushes `ghcr.io/chenophobia/learn-japanese-anki:latest`; PRs build without pushing. The Mac mini's launchd job pulls it every 5 minutes. None of `deploy/` changes.
- `npm run create-user`, `npm run set-password` and `npm run reseed` (with `RESEED_CONFIRM=yes`) work inside the container exactly as documented in the README.

## Deliberately not carried over

- Prettier, ESLint, svelte-check and vitest. The Achentic gates replace them: strict TypeScript, Biome, no comments, knip, jscpd, `node --test`.
- Pages without JavaScript. SvelteKit rendered every page on the server, so the sign-in form worked with scripts off and pages had content before scripts loaded. The React version renders in the browser; only the theme is painted server-side.
- Code comments. The template forbids them. The reasons they recorded are kept in [rationale.md](rationale.md).
