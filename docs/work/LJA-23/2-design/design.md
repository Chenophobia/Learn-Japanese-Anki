# LJA-23 design

## Found
- Overflow source: `src/client/shell/Header.tsx`. The Sign-out button swaps icon→text at the ad hoc `min-[360px]` breakpoint, not at `sm` (640px) like the ticket wants. Between 360-639px that extra "Sign out" text plus five nav links pushes content to 425px on a 390px screen (measured fact in the ticket).
- `ThemeToggle.tsx` and the Sign-out button are fixed `h-9`/`w-9` (36px) boxes — below the 44px touch-target floor at every width, not just the narrow ones.
- No `tools/verify/lib/devices.mjs` exists. Five flows (`stats`, `talk`, `practice*`) each hand-roll `Emulation.setDeviceMetricsOverride` with `mobile: true` but no `touch`/safe-area support and no shared fit/coverage/touch-target assertions — duplicated, and none of it is reusable for the new sizes.
- `index.html` viewport meta has no `viewport-fit=cover` and (correctly) no `maximum-scale`/`user-scalable`.
- Only existing safe-area usage is `BottomActionBar.tsx`'s `pb-[max(0.75rem,env(safe-area-inset-bottom))]` — the pattern to copy for the header's top/left/right insets.
- `cdp.mjs`'s `CdpSession` is a raw CDP client (no automation library); `clickOn`'s centre-point math is the right primitive to reuse for the "point at centre hits it" check.

## Shapes considered
1. Keep the `min-[360px]` breakpoint, just widen padding budget elsewhere. Rejected: that breakpoint has no reason to exist once Sign-out matches the ticket's own `sm` (640px) icon/label line: both icon-collapse spots converging on one breakpoint is simpler and is what the ticket's own done-check implies.
2. One `devices.mjs` function per concern (size, fit-check, touch-check) vs. a single object namespace. Chose plain exported functions (`forEachDevice`, `setDevice`, `clearDevice`, `fitsScreen`, `onScreen`, `notCovered`, `touchTargetOk`) matching the existing flat-export style of `cdp.mjs`/`harness.mjs`, each returning `{ok, detail}` so a flow logs specifics before throwing, instead of throwing inside the helper.

## Chosen
- Move Sign-out's icon/label swap to `sm:`, delete the `min-[360px]` variants it and the nav spacing used, add `min-h-11 min-w-11` (44px) floors to every nav item (links, ThemeToggle, Sign-out) via `inline-flex items-center justify-center`, and tighten nav/link horizontal padding at the narrowest widths so the 44px floors still fit 320-425px screens — tuned against the new flow, not hand-calculated.
- Add `viewport-fit=cover` to `index.html`.
- Give the header's `<nav>` safe-area padding on all four sides (`max(existing, env(safe-area-inset-*))`), background staying on `<header>` so it still reaches the edges.
- `tools/verify/lib/devices.mjs`: the required sizes (phone portrait/landscape pairs, iPad both ways), `setDevice(cdp, {width, height, insets})` (mobile+touch metrics + `Emulation.setSafeAreaInsetsOverride`), `clearDevice(cdp)`, and the four checks the ticket lists.
- `tools/verify/flows/responsive-shell.mjs`: signs in once, loops pages × sizes × themes for checks 1-4, a separate tap at the top for check 5, screenshots the five required combos.

## Files
`src/client/shell/Header.tsx`, `src/client/shell/ThemeToggle.tsx`, `src/client/index.html`, `tools/verify/lib/devices.mjs` (new), `tools/verify/flows/responsive-shell.mjs` (new).

## Risks
- 44px floors plus five links may still not fit 320px without further squeezing gaps/padding; resolved by iterating against the real flow, not arithmetic.
- `Emulation.setSafeAreaInsetsOverride` is untested in this codebase; if the installed headless Chrome rejects it, fall back to CSS env() alone and note it as unverified.

## Removed or simplified
- Deleted the `min-[360px]` breakpoint from `Header.tsx` entirely (5 call sites) in favour of the standard `sm:` breakpoint already used for the same icon/label swap — one fewer ad hoc breakpoint, no net new one added.
- `stats.mjs`, `talk.mjs` (`assertHeaderFitsNarrow`), `practice.mjs`, `practice-listening.mjs`, `practice-sentences.mjs` each hand-roll the same `Emulation.setDeviceMetricsOverride`/`clearDeviceMetricsOverride` pair. Once `devices.mjs` exists they switch to it, deleting the duplication instead of leaving a second, parallel way to emulate a device size.

## Sandbox note
Headless Chrome cannot start in this sandbox, so `node tools/verify/drive.mjs all` cannot run here. Implementation leans on `npm run gates` plus the existing `assertHeaderFitsNarrow` precedent for what CDP calls behave; the new flow's actual pass/fail is left for the orchestrator's out-of-sandbox check.
