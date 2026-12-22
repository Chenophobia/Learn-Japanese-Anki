# LJA-27 build report

## What changed and why (rounds 1-5, condensed)
`Talk.tsx` (composer `min-h-11`, shorter placeholder), `Login.tsx` (`min-h-11` button/remember-row), `devices.mjs` (`667x375` device) and the sign-out-before-login-check fix in `responsive-touch.mjs` are all settled — the reviewer confirmed "Talk, Sign in and the rest of your change look right; keep them." Rounds 2-4 chased flaky-looking verify-flow failures (`short:hidden` matching the harness's own default viewport, a mic-release timing bug, a stuck login navigation that turned out to be an auth redirect) — see prior commits for that history.

## Round 6: what a human reviewer found, and the real fix
The orchestrator's automated check had been passing, but a human measured the real page and found two independent bugs:

1. **The check itself was broken.** `responsive-cards.mjs`'s `rectOf` returned `el.getBoundingClientRect()` straight from `cdp.evalExpr` — a `DOMRect` doesn't survive `returnByValue`, so it arrived as `{}`. Every height/position comparison against it was `undefined`/`NaN`, which never fails a `<` or `>` check, so `assertCardContent`'s 120px floor (and `assertBarAnchored`'s/`assertButtons`' numbers) passed without measuring anything. Fixed `rectOf` to destructure the rect into plain numbers. The old "4 points 3px outside the border" spill probe was also replaced per the reviewer's exact spec: `scrollTop` is reset to 0, then every child of the back face's content wrapper *except the last* (the example/mnemonic, which may legitimately need scrolling) and the front face's single content element must sit fully inside the face's box.
2. **The page itself was too short, and centered overflow was unreachable.** With the check fixed, the real numbers were 72-74px (Practice, 844x390) and 57-59px (667x375) — both well under the ticket's 120px floor — and `justify-content: center` on the card face meant any content taller than the box had its top half pushed above the box with no way to scroll up to it. Fixed three things: `StudyCard.tsx`'s `FACE` now uses `[justify-content:safe_center]` (falls back to start-alignment on overflow, so tall content begins at the top and is fully reachable by scrolling down); `Shell.tsx`'s `main` padding is split into `pt-`/`pb-`/`px-` so only the *top* padding shrinks under `short:` (the bottom padding has to stay matched to the safe-area inset for the action bar's own anchoring check, so it's untouched); and Practice's "N cards from M topics" line (which forced ~48px just for its 44px `AutoPlayToggle`) is now `short:hidden`, with a duplicate `AutoPlayToggle` folded into the already-present mode-switch/topic-picker/weak-spots row (via a `showingPracticeRound` flag so it only appears when that round is actually showing) — the row needed that height anyway, so merging the toggle in costs nothing additional.

## Removed or simplified
The disproven round-3/4 settle-delay and retry stay removed. This round removes the old 4-point spill probe (replaced by the reviewer's element-containment check) and a standalone summary line on Practice at short heights (folded into the row that already exists, not duplicated space).

## How I proved it
`npm run gates` green (typecheck, biome, no-comments, unknown-data, knip, jscpd, `npm test` — 1128/1128). `npm run build` succeeds; inspected the compiled CSS directly to confirm cascade order where it mattered: `short:pt-1` appears after `sm:pt-6` in the stylesheet (wins when both match, e.g. at 844px wide *and* short), while `sm:pb-6` is untouched; `short:flex`/`.hidden` and `safe center` all compiled as expected.

## What I could not verify
Still can't start headless Chrome here. My hand-tallied budget for the tightest case (667x375: 57-59px + ~20px top-padding trim + ~48px from folding the summary line ≈ 125-127px) clears the 120px floor but with a narrower margin than I'd like, since I can't render it. The reviewer's own numbers and the fixed, now-real `assertCardContent` check are the actual judges of this round.

Followed the **Bug fix** playbook from `pstack:poteto-mode`.
