# LJA-27 build report

## What changed and why
`StudyCard.tsx`'s `FACE` class keeps `overflow-y-auto` (content too tall for the card scrolls inside it) and `short:gap-2`, with no forced min-height (removing a `min-h-[120px]` floor proved necessary in round 2: it forced the Practice card under the sticky action bar when the topic picker is open at 320px, breaking LJA-24's "action bar never under the card" rule — natural sizing plus the freed budget below clears 120px without forcing a size the surroundings can't afford). `VoiceCredit.tsx` and Practice's "doesn't affect" line stay `short:hidden`; Practice's "Missed N times" line does not (round 2: the harness's default, no-`setDevice` viewport also matches `short:`, not just the two named landscape phones, and that line is the only one any other flow checks by text at that viewport). `Study.tsx`/`Practice.tsx` title lines get `short:mb-1`. `Talk.tsx`: `min-h-11` on the text box, Hold to talk, Stop and Send; a shortened placeholder (the fixed-width mic button left too little room for the original). `Login.tsx`: `min-h-11` on the Sign in button and the "remember" `<label>`. `devices.mjs` gained the missing `667x375` landscape device. The three named verify flows got the ticket's checks; `responsive-talk.mjs`'s new mic-recording screenshot helper sleeps 1s before releasing, matching `Talk.tsx`'s 400ms minimum-clip floor (round 3).

## Round 5: what was broken, root cause, fix
`responsive-touch.mjs`'s `checkLoginAtAllSizes` kept failing "login form rendered" even after rounds 3-4's settle-delay and retry — both were guesses that a slow render was the problem, and both were wrong. The failure screenshot (`.verify-evidence/responsive-touch-failure.png`) showed the **Course Map**, not the login form: `src/server/auth/guard.ts`'s `routeForSession` redirects an *authenticated* visit to `/login` straight back to `/`. This flow signs in once at the top and never signs out, so every navigation to `/login` for the new login-touch-target check was being bounced home — a real logic bug in my test, not flakiness. Reverted the settle delay and retry (they fixed nothing and no longer earn their place) and added one `fetch("/logout", ...)` before the login-size loop, since nothing after that loop in this flow still needs the session.

## Removed or simplified
Reused the `short:` variant and the `WeakSpotsToggle` label pattern. No hard min-height on the card. Round 5 removed round 3/4's settle-delay and retry from `responsive-touch.mjs` — dead weight once the real cause (still-authenticated session) was found.

## How I proved it
`npm run gates` green (typecheck, biome, no-comments, unknown-data, knip, jscpd, `npm test` — 1128/1128) after every round. `npm run build` succeeds.

## What I could not verify
Still can't start headless Chrome here, so the sign-out fix isn't verified by me directly — but unlike rounds 3-4, this one is backed by the actual failure screenshot showing the wrong page, not a guess about timing.

Followed the **Bug fix** playbook from `pstack:poteto-mode`.
