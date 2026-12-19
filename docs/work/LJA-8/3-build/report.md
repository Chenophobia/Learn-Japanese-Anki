# LJA-8 build report: Practice tab

## What changed and why
First run: read-only `/api/practice` (join `user_cards`→`cards`→`units`, filterable by
kind); pure RNG-injected deck ordering in `practice-deck.ts` (no-immediate-repeat
shuffle, defer-4-to-6 for "Again soon"); `Practice.tsx`, wired into `App.tsx`/`Header.tsx`.
To avoid jscpd clones, extracted `CardStack.tsx`, `keyboard.ts`, `useCardReveal.ts`,
`useAutoPlaySound.ts`, `useCardAudioPanel.tsx`, `BottomActionBar.tsx`,
`ShowAnswerButton.tsx` out of Study.tsx; Study now uses the same pieces. Hand-fix
`8e3efc2` split slide state into one current/one outgoing slide (a recurring card was
staying invisible) and widened the header's 320px breakpoint.

## How I proved it (first run)
`npm run gates` exits 0 (285 tests incl. `practice-deck`/`practice`/`app`/`card-slides`
suites); `npm run build` succeeds. Gate fixes: jscpd import clone, Biome complexity 15,
Biome a11y on `role="group"`.

## Session pickup: confirmed, no changes
Checked every done-check line against the code: `/api/practice`, `practice-deck.ts`,
`Practice.tsx`, filters, empty state, shared Study hooks, feature-inventory all matched;
Practice uses neither `useAuthedJson` nor `useRevalidate`, so tab revisibility can't
reshuffle it. Ran the real server on a scratch `DATA_DIR`: 401 `no-store` signed out,
empty before rating, correct counts/filter after, repeated GETs identical.

## Bug fix: orchestrator's real-Chrome run
`card-audio.mjs` timed out: clicking "Play sound" with autoplay off never fired the
`seeked` event `assertReplayed` waits for. Root cause: that card had never played, so
its `<audio>` sat at `currentTime === 0`; `player.ts`'s `play()` sets `currentTime = 0`
unconditionally, a no-op there that fires no `seeked` in Chrome. `assertHappyPath`'s own
button/R-key checks dodge this because autoplay-on already moved `currentTime` past 0
first — the app plays correctly either way, so the gap is the test's signal, not the
product. Fix: `assertReplayed` also passes when audio was `paused` right before the
trigger and isn't after — additive to the `seeked` check, so already-covered cases keep
their stronger proof. `npm run gates` still green; could not re-run the browser flow
myself (no headless Chrome here) — the orchestrator's next run is the actual proof.

## What I could not verify
`practice.mjs`'s and `card-audio.mjs`'s browser assertions, the 320px header, and
keyboard/click interaction: headless Chrome can't start here.
