# LJA-27 build report

## What changed and why
`StudyCard.tsx`'s `FACE` class keeps `overflow-y-auto` (content too tall for the card scrolls inside it) and `short:gap-2`, with no forced min-height (see round 2 below). `VoiceCredit.tsx` and Practice's "doesn't affect" line stay `short:hidden`. `Study.tsx`/`Practice.tsx` title lines get `short:mb-1`. `Talk.tsx`: `min-h-11` on the text box, Hold to talk, Stop and Send; a shortened placeholder, since the fixed-width mic button left too little room for the original text. `Login.tsx`: `min-h-11` on the Sign in button and the "remember" `<label>` itself. `devices.mjs` gained the missing `667x375` landscape device. The three named verify flows got the ticket's checks.

## Round 2: what was broken, root cause, fix
1. `practice-weak-spots.mjs`'s "Missed N times" check failed: that flow never calls `setDevice`, so it runs at the harness's own default viewport, short enough to match `short:` too, not just the two named landscape phones. Reverted `short:hidden` on that one line (not part of the ticket's own budget; weak-spots mode isn't what `responsive-cards.mjs` exercises). Kept it on `VoiceCredit`/"doesn't affect" after confirming no other flow checks their text outside an explicit, taller `setDevice`.
2. `responsive-talk.mjs`'s own new placeholder-fit check found "Type here…" 1.5px over budget at 375px. Dropped the trailing ellipsis.
3. `responsive-touch.mjs`'s general touch-target sweep found the Practice card, forced to the 120px floor, mostly covered by the sticky action bar with the topic picker open at 320px — a state the ticket's own checks don't cover but the generic sweep does, breaking LJA-24's "action bar never under the card" rule. Dropped the floor back to `min-h-11`: `responsive-cards.mjs`'s own 120px check had already passed with the floor never needing to bind, so natural sizing plus the freed budget should clear 120px without forcing a size the surroundings can't afford.

## Round 3: what was broken, root cause, fix
1. `responsive-talk.mjs`'s new `shotMicRecordingAt` (the 375x667 screenshot helper) failed waiting for the spoken line to land. Root cause: it released the mic almost immediately after confirming `data-recording`, under `Talk.tsx`'s `MIN_CLIP_MS` (400ms) floor, so the clip was silently discarded — exactly why the original `assertMicHoldSurvivesDrift` sleeps 1000ms before releasing, which my leaner copy dropped. Added the same `sleep(1000)` before release.
2. `responsive-touch.mjs`'s new `checkLoginAtAllSizes` failed on its first call (320x568), timing out waiting for the login form. That call is the only place in this flow that transitions from `checkDesktopMouseLayout`'s `mobile:false` back to `mobile:true` touch emulation — every other `setDevice` call in the file stays within `mobile:true` throughout. Added a 200ms settle delay after `setDevice`, before navigating, so the emulation change is fully applied first.

## Removed or simplified
Reused the `short:` variant and the `WeakSpotsToggle` label pattern. No hard min-height on the card — removing that floor was itself a simplification once it proved unsafe.

## How I proved it
`npm run gates` green (typecheck, biome, no-comments, unknown-data, knip, jscpd, `npm test` — 1128/1128) after every round. `npm run build` succeeds.

## What I could not verify
Still can't start headless Chrome here, so neither the mic-timing fix nor the device-transition settle delay is verified by me directly — both rest on reading the exact failure (a deterministic `MIN_CLIP_MS` miss; a novel mobile-mode transition) rather than a reproduction. The orchestrator's next run is the real check.

Followed the **Bug fix** playbook from `pstack:poteto-mode`.
