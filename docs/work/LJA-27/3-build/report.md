# LJA-27 build report

## What changed and why
`StudyCard.tsx`'s `FACE` class: kept `overflow-y-auto` (content too tall for the card scrolls inside it instead of painting past the border) and `short:gap-2`, but dropped the `min-h-[120px]` floor back to the original `min-h-11` — see "orchestrator round" below. `VoiceCredit.tsx` and Practice's "doesn't affect" line stay `short:hidden` (the ticket permits hiding both under 500px tall). `Study.tsx`/`Practice.tsx` title lines get `short:mb-1`. `Talk.tsx`: `min-h-11` on the text box, Hold to talk, Stop and Send; placeholder shortened (the ticket allows a shorter one) since the fixed-width mic button left only 131-148px for the input. `Login.tsx`: `min-h-11` on the Sign in button and the "remember" `<label>` itself (the `WeakSpotsToggle.tsx` pattern). `devices.mjs` gained the missing `667x375` landscape device. The three named verify flows got the ticket's checks (card-content containment + 120px floor, composer touch targets + placeholder fit, login touch targets).

## Orchestrator round: what was broken, root cause, fix
1. **`practice-weak-spots.mjs` failed**: its "Missed N times" check never found the text. Root cause: that flow never calls `setDevice`, so it runs at the verify harness's own default headless viewport — which is short enough to match the `short:` variant (confirmed: `talk.mjs`'s own "Voice: VOICEVOX" check only passes because it had already called `setDevice` to a taller height first). My `short:hidden` on the missed-line hid it there too, not just on the two named landscape phones. Fix: reverted `short:hidden` on that one line — it isn't part of the ticket's own budget anyway, since weak-spots mode isn't what `responsive-cards.mjs` exercises. `VoiceCredit`/"doesn't affect" keep `short:hidden`: grepped every flow and confirmed none checks their text outside an explicit, taller `setDevice`.
2. **`responsive-talk.mjs` failed**: my own new placeholder-fit check caught that "Type here…" still needed 84.5px against 83px available at 375px — 1.5px short. Fix: dropped the trailing "…", comfortably under the limit.
3. **`responsive-touch.mjs` failed**: its general touch-target sweep found the Practice front-face card button (288x120 — exactly the 120px floor) mostly covered by the sticky action bar on `/practice` with the topic picker open at 320px wide — a different, pre-existing page state than any check this ticket added, where the topic/chapter checkboxes above the card leave much less room. Root cause: a CSS `min-height` is a hard floor — forcing the card to 120px pushed it past its real "fair share" there, overflowing under the sticky bar and breaking LJA-24's "action bar never under the card" rule. Fix: dropped the floor back to the original `min-h-11`; the ticket's own `responsive-cards.mjs` check (120px + no spill) had already passed with the floor doing nothing (never needing to push past the fair share), so natural sizing plus the freed budget (hidden lines, trimmed margins) should already clear 120px where the ticket requires it, without ever forcing a size the surrounding content can't afford.

## Removed or simplified
Reused the `short:` variant and the `WeakSpotsToggle` label pattern instead of adding a new breakpoint or touch-target convention. No hard min-height left on the card — removing the forcing floor was itself a simplification once it proved unsafe.

## How I proved it
`npm run gates` is green (typecheck, biome, no-comments, unknown-data, knip, jscpd, `npm test` — 1128/1128) after each round. `npm run build` succeeds; the built CSS shows `min-h-11` compiled (`min-height:calc(var(--spacing) * 11)`) and the hard `min-height:120px` rule is gone.

## Gate failures and how I resolved them
First round: biome's `noExcessiveCognitiveComplexity` flagged `responsive-touch.mjs`'s `run()` after inlining the login-size loop; extracted `checkLoginAtAllSizes`. None this round.

## What I could not verify
Still can't start headless Chrome in this sandbox, so the actual post-fix pixel heights at 844x390/667x375 and the touch-overlap fix are unverified by me directly — they rest on the orchestrator's first run (which exercised exactly those paths and passed on `responsive-cards`/`responsive-touch` before this round's targeted reverts) plus the reasoning above. The orchestrator's next run is the real check.

Followed the **Bug fix** playbook from `pstack:poteto-mode`.
