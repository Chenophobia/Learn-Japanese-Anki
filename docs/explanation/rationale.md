---
type: explanation
title: Why the code is the way it is
sources:
  - src/
  - scripts/
  - .github/workflows/
---

# Why the code is the way it is

The Achentic template forbids code comments, so the reasons the SvelteKit version kept in comments live here. Each entry is a decision a later change could undo by accident.

## Database

- **Rollback journal, not WAL.** `app.db` sits on a Docker Desktop bind mount (virtiofs). WAL's shared-memory index does not work across processes there: a second connection was seen to checkpoint and unlink `app.db-wal` while the app kept writing into the deleted file. `DELETE` mode needs only `fcntl` locks, which virtiofs implements, so contention becomes `SQLITE_BUSY` instead of silent loss. A test fails if the mode changes.
- **One process at a time.** Operator scripts run with the app and the update agent stopped (`stop`, `run --rm`, `start`). The 5 s busy timeout covers an accidental overlap.
- **Seeding takes the write lock first** (`BEGIN IMMEDIATE`), so two processes cannot both see an empty `chapters` table and seed twice. A non-empty `chapters` table implies complete units and cards because the seed is one transaction.
- **Titles sync by position, shape changes need `reseed`.** Renaming touches only titles, so progress survives. Rows are matched by order, which is why any mismatch in chapter count, unit count or order values writes nothing. Reordering units passes that check and puts titles on the wrong cards, so it needs `reseed` too.
- **`reseed` destroys progress** because `user_cards` and `review_logs` point at autoincrement `cards.id` values a reseed cannot keep.
- **Tests never import `src/server/db/index.ts`.** Importing it opens, migrates and seeds the database under `DATA_DIR`; on the host that is a second process on the live file. Tests use `test/support/test-db.ts`.

## Curriculum

- **Vocabulary lists are named by week** (`week13` to `week31` in `src/server/seed/vocab.ts`). The card content was planned from a 52-week JLPT N4 self-study course, `Japanese_N4_Full_Course.pdf`, and those are its week numbers.

## Scheduling

- **Due reviews come first and are never capped.** New cards come only from the first unit with an unseen card. A card is mature when it is in Review state with a stability of 21 days or more.
- **The daily new-card cap is per user per UTC day across all units.** Counting only the current unit would hand out a second full allowance when a unit finishes mid-day.
- **`introducedToday` counts review logs whose pre-review state was New.**
- **Retention counts only reviews of cards already in Review state**, so learning steps don't dilute it.
- **The streak ends today or yesterday**, so an unstudied morning doesn't zero it. It scans the full set of ever-active days, not the heatmap window alone, because best streak needs that full history anyway, and computing current streak from the same set removed a conditional second query.
- **The heatmap window is defined once** (53 weeks ending the Saturday on or after today) and shared by the query and the grid. They once disagreed by up to six days.
- **Accuracy counts the last 30 days that have at least one review, not the last 30 calendar days.** A user who returns after a long gap still sees 30 meaningful points instead of mostly empty ones.
- **Accuracy counts every review, not only reviews of cards already in Review state.** Retention (above) excludes learning-step reviews; accuracy includes them, so the two figures can differ for the same day.
- **Month labels need three columns of room**, or "Jul" and "Aug" overlap and the last label clips.

- **ts-fsrs 6 runs through its older `fsrs()` entry point, on the FSRS-6 model.** The package's new default model, FSRS-7, needs an extra memory value per card (`stabilityFast`) that the database has no column for, and must be rebuilt from each card's full review history. Staying on FSRS-6 leaves every stored card valid as it is. On a copy of the live database (143 cards, four ratings each), versions 5.4.1 and 6.0.1 gave the same stability, difficulty and state for all 572 outcomes; learning-step due times moved by at most 30 seconds. The random spread on long intervals uses a different generator, so one review's exact day differs, within the same range as before. A test pins the first-rating memory values so a change of model cannot slip in.
- **ts-fsrs 6 needs Node 24**, so the Dockerfile, CI and `engines` all name 24, and `@types/node` moves with them by hand.

## Auth

- **There is no sign-up page**, because open registration on a public address drew bot accounts.
- **Sessions are random 32-byte ids looked up server-side**, not signed tokens.
- **The proxy in front must pass the public host name on in `Host`.** The same-origin check compares it with the host in `Origin`. A proxy that does not makes every sign-in answer 403; the [Runbook](../runbook.md#every-sign-in-answers-403) has the fix.
- **`next` must be a same-site path.** Browsers strip tab, CR and LF before parsing, so `/\t/evil.com` would become `//evil.com`; any control character is refused outright, as are `//` and `/\`.
- **The guard keeps the query string** when it sends someone to sign in, so `/stats?x=1` comes back intact.
- **Passwords come from environment variables** in the operator scripts so they never land in shell history. Check for the success line, not the exit code: piping through `tail` once hid a failed creation.

## Study page

- **The server re-derives the expected card before accepting a rating.** A second tab or a slow submit would otherwise rate the wrong card. A mismatch is a 409, and the client reloads its data either way.
- **Revealing hides again only when the card id changes**, so reloading data for the same card never leaves a stale reveal, and a new card never arrives revealed.
- **No revalidation while a rating is in flight or an answer is showing.** The server would serve the same card back and only destroy the user's place. Clear both flags on every exit path; a stuck flag disables revalidation for the page's life.
- **Both faces share one grid cell and identical sizing**, so the flip can't change the page height and move the rating bar under the thumb.
- **The hidden face is `inert` and `aria-hidden`**; `backface-visibility` alone leaves it in the accessibility tree.
- **`StudyCard`'s `FACE` class keeps a `min-h-11` floor on top of the `min-h-0` that lets it shrink to fit a short screen.** With the Practice topic picker open, the card had shrunk past 44px before this floor was added; the floor guarantees the touch target without undoing the shrink above it.
- **`FACE` centres its content with `[justify-content:safe_center]` and lets it scroll with `overflow-y-auto`, not plain `justify-center`.** On a landscape phone the card's fair share of height can still be less than a long example sentence needs; `safe_center` starts the overflow at the top edge instead of centering it with the top half pushed out of reach, and `overflow-y-auto` lets a finger reach the rest inside the card instead of the extra text painting over the lines below it.
- **Each back face's trailing example or mnemonic line, and Practice's missed-count line, carry a `data-card-overflow` attribute.** The verify check that confirms a card's content stays inside its border uses the attribute to know which lines are allowed to run past the fold, instead of assuming the overflowing line is always the last child — assuming that broke once the missed-count line became a later child than the example.

## Practice

- **An explicit `?topics=` that resolves to nothing falls back to every learned topic, not an empty round.** Unknown or no-longer-learned ids in the address, and an empty `topics` value, both resolve this way on load or reload. Choosing "None" in the picker during a session stays empty, with no such fallback, because the ticket asks for a live empty selection without a reload. A change that made the two agree would break one of them.
- **Weak spots is a second shaping of the same "cards in play" list the topic picker already produces**, not a separate fetch. `/api/practice` carries each learned card's miss count and last-missed date alongside its faces, so turning the switch on or off, or changing topics while it's on, is the same pure client-side recompute `selectedCardIds` already did for topics. The topic count in "N weak spots from M topics" is the chosen topic count, not the count of topics that actually contributed a weak card, matching the existing "N cards from M topics" wording.
- **The weak-spot tie-break is most-recently-missed first.** Two cards with the same miss count sort by `lastMissedAt` descending, so a card missed again today outranks one not seen since last month even at an equal score.
- **The open topic picker caps its content at `max-h-28` with its own `overflow-y-auto`.** Nothing else bounded its height; an eleven-chapter list left the surrounding flex column no room for the card or the action bar below it, no matter what floor the card itself has.
- **Below a 500px-tall viewport, the mode switch, the topic picker and Weak spots share one row.** Stacked on their own rows they left too little height above the card on a landscape phone. The `short` custom variant (`@media (max-height: 499px)`, alongside `dark` in `app.css`) reuses `Header`'s `sm:contents` trick to dissolve the topic-picker/Weak-spots wrapper into that row only below that height. At that same height a second `AutoPlayToggle` appears as a sibling of that row (`short:flex` on a wrapper hidden everywhere else), because folding the toggle into the row itself once shrank its own touch target below 44px when the topic picker was open; the original toggle next to the round's summary line is left in place for every taller viewport.
- **`compact` (`@media (max-height: 499px) or (max-width: 350px)`) is a second, wider variant than `short`.** The narrowest supported phone (320px wide, 568px tall) needs the same vertical budget back even in portrait, where `short` (height only) does not fire; widening `short` itself would also catch landscape sizes that do not need every one of these trims, so the two stay separate variants with separate uses in `Practice.tsx`.
- **Practice's missed-count line renders inside the card's scrollable back face, through `CardStack`'s `extraBack` slot, instead of below the card.** Hiding it on a short viewport conflicted with weak-spots mode always needing to show it; placing it inside the already-scrollable face satisfies both the touch-target budget and the always-visible requirement at once.

## Listening

- **The English comes from the recorded text's brackets, parsed per kind.** A kanji example word splits on the em dash, so `日本 (にほん — Japan)` yields `Japan`. A grammar example keeps its whole parenthetical, so the bracketed sentence becomes the answer. The two seed shapes hold the English in different places.
- **Eligibility and wrong choices count the whole learned set, not the chosen topics.** A kind qualifies when four distinct answers exist across every learned card of that kind. Distractors come from that same full set. A narrow topic choice still offers four plausible options.
- **Listening sends no request and stores no score.** It reuses the read-only practice payload and the pure shuffled deck. The running score lives only in the component, so `user_cards` and `review_logs` never change.

## Sentences

- **Tiles split on a literal particle scan, not a segmenter.** を and 、 always end a tile; は が に で と も へ や の から まで より only end one when a kanji or katakana character follows. This is the ticket's own heuristic, so it is not checked for correctness directly; a sweep over every vocabulary and grammar example sentence in the seed instead enforces the invariants a wrong split would break: no tile cuts a kanji or katakana run, no tile is empty, and the tiles rejoin the sentence.
- **A sentence that splits into fewer than two tiles is left out**, because there is nothing to rebuild.
- **The mixed-in tile count tracks the number of other sentences in play**, capped at two, sampled from those sentences' own tiles and never matching an answer tile's text. Fewer other sentences in play means fewer tiles are mixed in.
- **Checking compares the joined text of the placed tiles against the joined correct tiles.** Tiles carry a numeric id so repeated text stays distinguishable to tap, but the comparison drops the id, so repeated tiles are interchangeable with no extra matching logic.
- **Sentences sends no request and stores no score**, the same as Listening: it reuses the read-only practice payload and the pure shuffled deck, so `user_cards` and `review_logs` never change.
- **Romaji leaves kanji untouched in a mixed kanji/kana sentence.** The existing romaji function converts kana mora by mora and passes any character it does not recognize through unchanged, kanji included. Every sentence in play today is all-hiragana, so this has not yet reached the screen.
- **`example-text.ts#splitExample` replaced two near-duplicate parenthetical parsers**, `card-audio.ts#japaneseOnly` and `listening.ts#parenthetical`. `useCardAudio` also takes the lookup text directly instead of a card item, so Sentences reuses both instead of adding a third copy.

## Talk

- **A talk lives only in the browser.** The server writes nothing to `user_cards`, `review_logs` or any other table for it, because the schema stays frozen and the client resends the talk so far on every turn.
- **The stream to the browser is NDJSON of `{type: "delta"|"done"|"error"}`, not the raw Anthropic SSE events forwarded as they arrive.** It lets the client tell a clean end from a refusal, a `max_tokens` cutoff or an upstream failure without parsing Anthropic's wire format twice. It also keeps the client decoupled from the SDK.
- **Starting a talk and sending a reply are two endpoints, not one with a mode flag.** Starting carries no user line and does not count against the daily cap; replying does, and the two need different validation.
- **A refusal or a reply cut off by `max_tokens` ends the stream as one `error` event with nothing committed.** The partial text already sent to the browser is dropped there too, so a cut-off reply never reaches the talk as if it were complete.
- **The daily turn count lives in memory, per user, keyed to the UTC day boundary the streak and the new-card cap already use.** It is not persisted, so it does not survive a restart, matching a talk's own lack of persistence.
- **The browser posts the raw clip bytes with the recorder's own content type; the server builds the one multipart request whisper-server needs.** No inbound multipart parser is added, and the clip is still passed on untouched with its content type, so there is nothing extra to get wrong on the way in.
- **Pressing the mic calls the same `SpeechQueue.stopAll()` that Stop, New talk and sending a typed line already call (LJA-20).** A held mic button must never record over the partner's own voice; reusing the one stop path means recording and playback can never run with the queue still speaking, instead of a second, separate "stop" notion for voice input.
- **The end-of-talk review is one buffered `messages.create()` call with `output_config.format` set to a JSON schema, not a streamed reply.** The ticket requires the answer checked against a fixed shape before anything reaches the browser; a stream can't do that. The JSON schema is `z.toJSONSchema()` of the same `zod/mini` schema the server parses the answer with, not a hand-duplicated shape or `zodOutputFormat()` (which needs full `zod`, not `zod/mini`).
- **"Nothing to correct" is a fixed client message shown for an empty `corrections` array, never model-generated prose.** Trusting Claude to say "no mistakes" in its own words is exactly the kind of invented-correction risk the ticket warns about; an empty array is unambiguous and the copy for it lives in code, not in the model's answer.
- **The review still writes nothing to the database.** It extends "a talk lives only in the browser" (above) rather than overriding it: ending a talk and reviewing it changes no row in `user_cards` or `review_logs`.
- **The VOICEVOX client lives in `src/server/`, not `scripts/audio/`.** It started as a build-time tool for recording card audio; Talk's speech now calls it at runtime, so `scripts/audio/generate.ts` imports the one copy in `src/server/voicevox.ts` instead of each side keeping its own.
- **The sentence splitter tracks quote-bracket depth (「」『』) and only treats 。！？!? or a line break as a boundary at depth zero.** This keeps `「そうですか。」と言いました` as one sentence instead of splitting inside the quotation.
- **`synthesizeSentence` never retries and returns `null` on any engine failure**, so one bad sentence shows the "voice unavailable" line instead of stalling the reply or repeating a request to an engine that already failed.
- **The voice name is cached once fetched, but never cached on failure.** A later call can still succeed once the engine comes back, instead of showing no credit for the rest of the process's life.
- **A partner turn's id is allocated before its reply starts streaming, not when the reply commits.** The "speaking" mark is keyed to that id, so it keeps pointing at the right line when the streaming placeholder is replaced by the committed turn.
- **`ActiveTalkFooter` renders `<VoiceCredit>` before the form, not after.** The footer needs the form to be its last, bottom-most element so it sits flush against the true bottom edge on iPhone and iPad; a voice credit line after the form left a gap above that edge instead. Only Talk's own call site moved, not `VoiceCredit.tsx`, which stays shared with the card-audio panel.
- **The composer's text box carries a `min-h-11` floor and the shorter placeholder "Type here".** Every composer control needs a 44px touch target, which the box did not have; the old placeholder, "Type in Japanese…", no longer fit once the fixed-width mic button and Send had already narrowed the box at the smallest supported width.
- **The mic button captures the pointer on `pointerdown` and does not listen for `pointerleave`.** A touch hold that drifts a few pixels fires `pointerleave` once nothing holds the pointer, which used to stop the recording; `setPointerCapture` keeps the button receiving events, so only `pointerup` and `pointercancel` end a hold. The button also has a fixed `w-32` width, so its label swapping between "Hold to talk", "Recording Ns" and "Listening…" cannot push Send off screen.
- **End and review and New talk show only an icon below `sm:`.** "Talk", both buttons' full text and the sound toggle need more room than a 320px-wide screen has; the icon-only pattern matches Header's Sign-out (LJA-23), with `aria-label` carrying the full name at every width.

## Look and feel

- **The active nav indicator is its own bar.** A bottom border on a rounded box arcs up the corners, and iOS Safari antialiases those arcs into a visible bleed.
- **The nav's five links sit inside their own `justify-between` row, not a fixed `gap` on `<nav>`.** Centring each label in a `min-w-11` box leaves more side padding around a short label than a long one, so a single gap value stacked on top of that slack still lands uneven between pairs. `justify-between` makes the four gaps equal by construction instead.
- **Below 640px wide, the theme toggle and sign-out collapse into one 44x44 "More options" menu.** Five 44px nav links, two separate 44px icon buttons and four required 8px gaps add up to more than 320px regardless of font, so the two buttons share one menu there; at 640px and up they stay two separate controls.
- **Theme lives in a cookie and is painted server-side**, along with `theme-color`, because the toggle can disagree with the OS and a mismatched status bar is most visible in standalone mode.
- **Icon links are root-absolute.** iOS reads the touch icon from whatever page is open when you add it to the home screen; a relative href 404s on `/study`.
- **Reduced motion means zero duration, never a missing feature.** CSS is collapsed globally in `app.css`; JavaScript animations must ask.
- **Rolling numbers round, never truncate**, so they land exactly on the server's count.
- **The heatmap scrolls instead of shrinking** on narrow screens and starts scrolled to today. Padding sits on the inner content because Safari ignores a scroll container's right padding.
- **Heat and rating colours** were checked with the dataviz ordinal-ramp rules in both themes (monotone lightness, a step of at least 0.06, the lightest step at 2:1 against the surface).
- **The header's background sits on `<header>`, its safe-area padding on the `<nav>` inside.** A notched or rounded screen needs the background to reach the true edge while the links and buttons stay inset from it; splitting the two elements gets both without a second layer.
- **A route reaches the real bottom edge through `Shell({ fullHeight })`, not per-route CSS.** Every route's `main` is already `flex-1 min-h-0 overflow-y-auto` inside a `flex h-dvh flex-col` column (below); `fullHeight` additionally drops `main`'s own bottom padding, so a route's own flexbox can reach the viewport's true bottom edge instead of a `ResizeObserver` measurement or a second `position: fixed` footer that would re-implement `Header`'s centering and safe-area padding. Only `/talk` sets it.
- **The shell locks to `h-dvh`, not `vh`.** iOS Safari's toolbar grows and shrinks while the page scrolls, and a height measured from `vh` can put the bottom action bar under that toolbar.
- **The bottom action bar keeps both `mt-auto` and `sticky bottom-0`.** `main` is a bounded flex column (`flex-1 min-h-0 overflow-y-auto`), not the whole document. `mt-auto` pins the bar to the bottom of its own column when the content above it is short; `sticky bottom-0` keeps it pinned while that content scrolls past underneath, on a Sentences or Listening round whose revealed state can grow taller than the screen.
- **`BottomActionBar` also carries an explicit `z-10`.** A backstop so its stacking order is never left to chance against whatever the card above it does on a screen size not covered by testing.
- **`main` and the action bar pad their left and right edges with `max(1rem, env(safe-area-inset-left/right))` (`1.5rem` from `sm:`), not a flat `px-4`/`sm:px-6`.** A landscape phone's side insets can be wider than that flat padding, which let "Show answer" and the card sit inside the inset instead of clear of it; both files read the same expression so their content lines up.
- **The action bar's own background spans the true viewport width with `w-screen` and `margin: calc(50% - 50vw)` on each side, not a negative margin sized to cancel `main`'s padding.** A margin sized to `main`'s padding only cancels that padding; once the viewport passes `main`'s `max-w-3xl` and `main` gains its own centering margin too, the same fixed negative margin falls short of the true edge again. The viewport-relative formula spans edge to edge regardless of `main`'s own width, margin or padding. A second, inner wrapper around the bar's children repeats `main`'s `mx-auto max-w-3xl` and the same inset-aware padding, so the buttons line up with the card above them instead of stretching to the full-bleed bar's own width.
- **No element in the study or practice card chain takes an explicit height while it is also a CSS Grid item.** Grid's default `stretch` sizes a grid item to its row only when the item's own size is `auto`; an explicit height, even `height: 100%`, opts the item out of stretch and falls back to percentage resolution, which then needs its own ancestor chain to be definite. `h-full` stays only on `StudyCard`'s outer `<div>`, a plain block child of the grid item above it, not a grid item itself.
- **The card's glyph and text sizes use `clamp()` tied to `dvh`, not a width breakpoint.** A landscape phone is wide but short, so a bump keyed to width once picked the biggest size exactly when height was tightest. Each element keeps its original Tailwind size class (`text-8xl` and the rest) alongside the inline `clamp()` style only so the verify flows' class-name selectors keep matching; the inline style, not the class, sets the rendered size.

## CI

- **GitHub checks each change once, on its pull request.** A push to `main` only builds and pushes the image, and CodeQL scans `main` alone. Ticket work the Mac mini pushes straight to `main` has passed the same gates and browser drive there. The pull request run stays for tickets the Mac mini checked too: it tests the change against `main` as it is by then, in a clean copy, and has caught a failure that passed on the Mac mini.
- **Nothing runs on a timer.** A merge done by auto-merge that a workflow switched on, as for Dependabot, starts no workflow on `main`, so such an update reaches the image with the next push to `main`. The CI workflow can also be started by hand to rebuild it sooner.
- **Old images are pruned after each push, not on a schedule.** The job runs after the image is pushed, so it never deletes the image the Mac mini is about to pull, and `latest` is excluded by name. It keeps four more for a rollback. Images built before the repository was recreated on 2026-12-19 came from a history that no longer exists, so they were no use as rollback points.
- **The image builds on an arm64 runner.** The Mac mini is Apple Silicon. Building natively avoids a slow emulated compile of better-sqlite3.
- **Auto-merge stops unless `main` requires the checks.** With no required check, `gh pr merge --auto` merges at once: Dependabot's vite fix merged 11 seconds after it opened, on 2026-12-19, while the recreated repository had no ruleset.
- **Major versions from Dependabot wait for a person.** Dependabot reports a group's largest bump, so a group holding one major update is never merged by itself.
