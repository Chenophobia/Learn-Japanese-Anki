# LJA-27 build report

## What changed and why
`StudyCard.tsx`'s `FACE` class: `min-h-[120px]` (was `min-h-11`, 44px) floor, `overflow-y-auto` so content that still doesn't fit scrolls inside the card instead of painting past its border, and `short:gap-2` (was a flat `gap-6`) to shrink the gap between reading/romaji/meaning/example only on the two short landscape phones. `VoiceCredit.tsx` and `Practice.tsx`'s "doesn't affect"/missed lines get `short:hidden` — the ticket explicitly allows hiding both under 500px tall, and removing them frees the vertical budget the 120px floor needs. `Study.tsx`/`Practice.tsx` title lines get `short:mb-1` for the same reason (Practice already had it; Study didn't). All of this reuses the existing `short:` variant (`max-height:499px`, already used for LJA-24's layout) so upright phone and iPad layouts are untouched, per check 3.

`Talk.tsx`: `min-h-11` added to the text box, Hold to talk, Stop and Send; placeholder shortened from "Type in Japanese…" to "Type here…" (the ticket allows a shorter placeholder) since the fixed-width mic button left only 131-148px for the input, too narrow for the old text. `Login.tsx`: `min-h-11` on the Sign in button and on the "remember" `<label>` itself (the same "whole row is the target" pattern already used in `WeakSpotsToggle.tsx`).

`tools/verify/lib/devices.mjs`: added the missing `667x375` landscape device the ticket's done-check needs. The three named verify flows got the ticket's checks: `responsive-cards.mjs` checks 1-3 (`assertCardContent`: 120px floor + no content painted past the visible face's border, via `elementFromPoint` just outside each edge), `responsive-talk.mjs` check 4 (`assertComposerTouchTargets`: 44x44 + no overlap; `assertPlaceholderFits`: canvas-measured placeholder width against the input's available width at >=375px) plus a second, lighter mic-recording screenshot at 375x667, `responsive-touch.mjs` check 5 (`checkLoginAtAllSizes`, extracted to its own function to stay under the complexity gate).

## Removed or simplified
Nothing to delete: every touched file had a genuine layout gap, not dead weight. Reused the `short:` variant and the `WeakSpotsToggle` label pattern instead of adding a new breakpoint or touch-target convention (see design.md).

## How I proved it
`npm run gates` is green (typecheck, biome, no-comments, unknown-data, knip, jscpd, `npm test` — 1128/1128). `npm run build` succeeds; the built CSS contains both `min-height:120px` and the `499px` `short:` media query, confirming the new Tailwind classes compiled rather than being silently dropped.

## Gate failures and how I resolved them
Biome's `noExcessiveCognitiveComplexity` flagged `responsive-touch.mjs`'s `run()` (18 > 15) after inlining the login-size loop; extracted it to `checkLoginAtAllSizes`, bringing `run()` back under the limit. No other failures.

## What I could not verify
This sandbox cannot start headless Chrome, so I could not run `node tools/verify/drive.mjs all` or see actual rendered pixel sizes at 844x390/667x375. The 120px card floor and the hidden-lines budget rest on hand-tallied arithmetic in design.md's Risks section, not a measurement — the orchestrator's run (`.verify-evidence/orchestrator-check.txt`) is the real check, including the ticket's screenshots (Study back, Practice Cards front/back at 844x390 and 667x375; Talk composer recording at 375x667; Sign in at 390x844).

Followed the **Bug fix** playbook from `pstack:poteto-mode`.
