# LJA-8 design: Practice tab

## What I found
Study.tsx owns card turning, slide transitions, keyboard guards, and audio
(`useCardAudio`, `autoplay-preference.ts`, shared via `localStorage`). `/api/study`,
`/api/map`, `/api/stats` are plain handlers in `app.ts`: `requireUser` → query →
`sendJson` (always `no-store`). "Learned" = has a row in `user_cards`; it joins
`cards`/`units` for `unitKind`. Routing is a hand-rolled `pathname`-only store
(`router.ts`); query strings aren't tracked, so a page owns its own `?kind=` via
`history.replaceState` + reading `location.search` on mount.

## Shapes considered
- Copy Study's card/keyboard code into Practice.tsx — rejected: jscpd runs at
  threshold 0 and the ticket forbids it.
- One shared hook that also handles rating — rejected: digit-key rating vs.
  Next/Again-soon differ enough to add branching for no reuse gain.
- **Chosen**: extract slide transitions (`CardStack.tsx`), keyboard predicates
  (`keyboard.ts`), and `useCardReveal(resetKey, {active, play, onAfterReveal})`
  into `components/`/`shell/`. Study keeps its rating-key handler; Practice's
  `onAfterReveal` wires Space/Enter to "Next". Deck ordering (shuffle, no-repeat,
  "again soon" defer) is pure logic with an injected RNG in `practice-deck.ts`.

## Files touched
`practice-deck.ts`, `server/practice.ts`, `server/http/app.ts`, `CardStack.tsx`+
`card-slides.ts`+`keyboard.ts`, `pages/Study.tsx` (slimmed), `pages/Practice.tsx`,
`App.tsx`/`Header.tsx`, `feature-inventory.md`, tests under `test/shared/`,
`test/server/`, `test/client/components/`, `tools/verify/flows/practice.mjs`.

## Risks
- jscpd is zero-tolerance; the extraction must be real, not partial.
- 320px header fit and the browser flow can't be verified in this sandbox (no
  headless Chrome); the orchestrator runs `drive.mjs` after and saves screenshots.
- The no-repeat and "4-6 cards" rules only hold with the RNG injected everywhere
  tests need determinism; `Math.random()` stays at the call site in Practice.tsx.

## Session pickup (this run)
The feature and both hand-fixes (card-slides current/outgoing split, Header's
360px breakpoint) were already on the branch, with tests. I checked every
done-check line against the code, found none falling short, and changed no
source file — see `3-build/report.md`.
