# LJA-2 design: app shell, theme, revalidation

## Found
- `main`'s SvelteKit reference: layout nav (accent bar is a separate absolute span, never a border — Safari rounds-corner bleed), `theme` cookie (1y, SameSite=Lax, not HttpOnly, coerces invalid to light), server paint via `%theme%`/`%themecolor%` into `app.html`, pure `shouldRevalidate(bfcache, wasHidden, ratingInFlight, answerRevealed)`, `pageshow`/`visibilitychange` wiring in the layout with a `wasHidden` latch, per-page `<svelte:head><title>`.
- Groundwork already has: cookie-based theme paint (`cookies.ts#themeOf`, `page.ts#renderIndex`), the `shouldRevalidate` port in `src/shared/revalidate.ts`. Missing: the set-theme endpoint, any header/nav, any router, and the placeholder `/study`/`/stats` pages (today `App.tsx` renders one placeholder for every path).
- No router dependency exists or is needed — nav is 3 known paths.
- Client has no DOM test runner (`npm test` is `node --test` on `.ts` only); client-side wiring is proven only by the browser flow.

## Shapes considered
- Router: a real history-based store vs. a one-off `pathname === X` ladder (status quo). Chose `useSyncExternalStore` over `popstate` + a `navigate()` that pushes state and re-dispatches `popstate` — smallest primitive that satisfies "no full reload," no dependency.
- Revalidation plumbing: call page `fetch`s directly from the shell (coupled, SvelteKit-style `invalidateAll` has no React analog) vs. a tiny pub/sub (`onRevalidate`/`emitRevalidate`) the shell drives and pages subscribe to. Chose pub/sub: shell owns the one visibility/bfcache listener (mirrors the layout), pages own what "reload" means. Placeholder pages subscribe and bump a visible counter — real fetches land when later tickets fill the pages; the wiring is production code, not a stub.
- Busy flags: ticket asks for them to exist now, defaulting to not-busy, for the study ticket to set later. A mutable exported object (`revalidationFlags`) mirrors the Svelte `$state` shape closest; no reactivity needed since it's only read inside the event handler.

## Files
- `src/server/http/cookies.ts`, `src/server/http/app.ts` — `themeCookieHeader`, `POST /api/theme`.
- `src/client/shell/` (new) — `router.ts`, `revalidate-bus.ts`, `revalidation-flags.ts`, `useRevalidate.ts`, `Shell.tsx`, `Header.tsx`, `ThemeToggle.tsx`.
- `src/client/pages/` (new) — `Map.tsx`, `Study.tsx`, `Stats.tsx` placeholders.
- `src/client/App.tsx` — route switch + title effect.
- `test/server/http/cookies.test.ts`, `test/server/http/app.test.ts` — theme cookie/endpoint.
- `tools/verify/flows/shell-theme.mjs` (new).

## Risks
- The visible revalidate-counter on placeholder pages could read as throwaway; it is the real subscription real pages reuse, just with no real data yet to refetch.
- Simulating tab-hidden/bfcache in headless Chrome needs overriding the read-only `document.visibilityState` and a synthetic `PageTransitionEvent` in the flow script — not a production code change, but worth flagging since it's a test-only trick.
- Icon-swap reduced-motion is already covered by the global CSS kill-switch in `app.css`; no new JS branch needed, so nothing to verify there beyond "still true."
