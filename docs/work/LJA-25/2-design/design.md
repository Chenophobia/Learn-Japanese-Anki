# LJA-25 design

## Found
- Shell.tsx wraps every route in the same `<main className="...p-4 sm:p-6">{children}</main>`; Talk has no way to reach the true viewport edges without a per-route layout hook.
- Talk's log is capped at `max-h-[60vh] overflow-y-auto` (an arbitrary cap, not "the space between the title row and the footer"); it never scrolls to the newest line on its own.
- The footer sits in normal document flow below the log, so on tall screens it lands mid-page, not pinned to the bottom edge.
- Mic button label changes width ("Hold to talk" -> "Recording 2s" / "Listening…"), pushing Send off-screen at 390px (measured fact in the ticket).
- Mic button wires `onPointerUp`, `onPointerLeave` and `onPointerCancel` to the same stop handler; `onPointerLeave` fires on small drifts because nothing holds pointer capture, which is the actual cause of the "12px move stops recording" bug.
- The text input is `text-sm` (14px), under iOS's 16px no-zoom floor. End-and-review/New-talk lack the 44px floor Header's nav got in LJA-23.

## Shapes considered
1. Measure header/footer height in JS (ResizeObserver) and set the log's height inline. Rejected: fragile across breakpoints/safe-area insets, adds state for no real gain.
2. `position: fixed` footer plus a JS-measured spacer. Rejected: re-implements Header's `mx-auto max-w-3xl` centering and safe-area math a second time.
3. Thread one `fullHeight` boolean through Shell so `/talk`'s `<main>` becomes a flex column pinned to `100dvh`; plain flexbox (`flex-1 min-h-0`) then computes the log's height with no JS measurement, and every other route's `<main>` is untouched.

## Chosen
Option 3. `Shell({ fullHeight })`: when true, wraps `Header` + `main` in a `flex h-dvh flex-col` div; `main` becomes `flex-1 min-h-0 overflow-y-auto` with no bottom padding (top/side padding only) so a route can reach the real bottom edge. `App.tsx` passes `fullHeight={path === "/talk"}`. Default path (every other route) is byte-identical to today.

Inside Talk: active-talk root is `flex h-full min-h-0 flex-col`; title row `shrink-0`; log `flex-1 min-h-0 overflow-y-auto` (the `60vh` cap is gone); footer `shrink-0` with `pb-[max(1rem,env(safe-area-inset-bottom))]`. Starters keep normal flow (own `pb-4 sm:pb-6`), so a short landscape phone still page-scrolls inside `main` per done-check 2, rather than being clipped by a fixed box. The ended/review view is left in the same flex column (no extra wrapping); if its content outgrows the box, `main`'s own `overflow-y-auto` scrolls the whole thing, satisfying done-check 7's readability without a second nested scroller.

A `logRef` + effect sets `scrollTop = scrollHeight` whenever turns/streaming text change, so the newest line stays in view.

Mic button: fixed width (`w-32`) so the label swap can't resize it; `touch-none`; `setPointerCapture` on down; drop `onPointerLeave` (the bug's actual cause), keep only `onPointerUp`/`onPointerCancel`; add `onContextMenu` + a native `selectstart` listener + `-webkit-touch-callout:none`, matching the ticket's "ignores contextmenu and selectstart" check. Input moves to `text-base` (16px).

## Files
`src/client/shell/Shell.tsx`, `src/client/App.tsx`, `src/client/pages/Talk.tsx`, `tools/verify/flows/responsive-talk.mjs` (new, reusing `tools/verify/lib/devices.mjs`).

## Risks
- Three levels of `flex-1`/`min-h-0` nesting (Shell main -> Talk root -> log) breaks silently if one level drops `min-h-0`; only a live browser shows this, not gates.
- Pointer capture plus Chrome's touch-emulation-over-mouse-events is unverified until the orchestrator's out-of-sandbox check runs.

## Removed or simplified
- Deleted the `max-h-[60vh]` magic cap, replaced by the actual available space via flexbox.
- Deleted the `onPointerLeave` handler on the mic button: three wires to one stop handler collapses to two (up, cancel), removing the spurious-leave bug instead of patching around it.
