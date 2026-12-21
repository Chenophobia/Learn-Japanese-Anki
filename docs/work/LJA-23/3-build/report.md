# LJA-23 build report

## What changed and why
Followed `2-design/design.md`.
- `src/client/index.html`: viewport meta gained `viewport-fit=cover` (done-check 4), still no `maximum-scale`/`user-scalable` (done-check 5).
- `src/client/shell/Header.tsx`: Sign-out's icon/label swap moved from the ad hoc `min-[360px]:` breakpoint to the standard `sm:` (640px); every nav link and both buttons now carry `inline-flex min-h-11 min-w-11 items-center justify-center` (44px touch floor, done-check 3); `<nav>` got four-sided safe-area padding (`max(existing, env(safe-area-inset-*))`, done-check 4), tighter below `sm:`. The background stays on `<header>` so it still reaches the edges.
- `src/client/shell/ThemeToggle.tsx`: button `h-9 w-9` -> `h-11 w-11`.
- `tools/verify/lib/devices.mjs` (new): `DEVICES` (the seven sizes), `insetsFor`, `setDevice`/`clearDevice`, and the four checks `fitsScreen`/`onScreen`/`notCovered`/`touchTargetOk`.
- `tools/verify/flows/responsive-shell.mjs` (new): signs in once, asserts the zoom-safe viewport meta, logs menu-vs-screen width at 360/390/430, then loops the six pages x seven devices x light/dark running done-check steps 1-4, and screenshots every page at the five required sizes.

## Removed / simplified
- Deleted the `min-[360px]` breakpoint from `Header.tsx` (all five call sites); both icon-collapse spots now converge on `sm:`.
- `stats`, `talk`, `practice`, `practice-listening`, `practice-sentences` flows: their hand-rolled `Emulation.setDeviceMetricsOverride`/`clearDeviceMetricsOverride` pairs now call the shared `setDevice`/`clearDevice`, deleting the duplication.

## Change found while verifying
`setDevice` only sent `mobile: true`; the design doc says "mobile+touch" and the done-check says "touch on". Added `Emulation.setTouchEmulationEnabled` to `setDevice`/`clearDevice`. Layout must not depend on it (iPadOS note), so the five reused flows are unaffected.

## How it was proved
`npm run gates` exits 0: typecheck, biome, no-comments, external-data, knip, jscpd, 1128 tests. The new flow's real pass/fail against headless Chrome is UNVERIFIED here (Chrome cannot start in the sandbox); left to the orchestrator's out-of-sandbox `node tools/verify/drive.mjs all`.

## Could not verify
Live Chrome behaviour of the new flow and the 44px-floor fit at 320px (design flagged this as tight; tune against the real flow if it overflows). No gate failures were hit.

## Follow-up bug fix (sign-in sequencing)
The flow signed in once then looped every page including `/login`. `guard.ts` redirects an authenticated request to `/login` back to `/`, so `waitForPage(cdp, "/login")` waited for the login form on a page that was now `/` and timed out every run. Fixed `run()`: per theme, set the theme (cookie-based, survives logout), sign out and check `/login` unauthenticated across devices, then sign back in and check the five authed pages. No other file touched; still comment-free.

## For the docs writer
A new verify flow `responsive-shell` now runs under `node tools/verify/drive.mjs all`; no new commands or settings for end users.
