# LJA-2 build report: app shell, theme, revalidation

## What changed

### Server
- `src/server/http/cookies.ts` — added `themeCookieHeader(theme)`: `theme=<v>; Path=/; SameSite=Lax; Max-Age=31536000`, with `Secure` appended only when `NODE_ENV==="production"` and no `HttpOnly` (so the client toggle can read it). Named the cookie once as a module-local `THEME_COOKIE` const and a `THEME_COOKIE_MAX_AGE` const, and routed `themeOf` through `THEME_COOKIE` instead of the hardcoded `"theme"` literal.
- `src/server/http/app.ts` — added `handleTheme(req, res)` and registered `POST /api/theme` alongside `/api/login` and `/logout`. It reuses the existing `rejectCrossOrigin`/`readJsonBody`/`sendJson` helpers: cross-origin is 403, a JSON parse failure is `400 {error:"Malformed request."}`, otherwise it coerces leniently (`theme === "dark" ? "dark" : "light"`, anything else is light) and replies `200 {theme}` with `set-cookie: themeCookieHeader(theme)`.

### Client
New `src/client/shell/`:
- `router.ts` — `usePath()` via `useSyncExternalStore` over `popstate` + `window.location.pathname`; `navigate(path)` does `history.pushState` then dispatches a `PopStateEvent` so subscribers re-read.
- `revalidate-bus.ts` — module-level `Set` with `onRevalidate(listener)` (returns unsubscribe) and `emitRevalidate()`.
- `revalidation-flags.ts` — `revalidationFlags = { ratingInFlight: false, answerRevealed: false }`, a plain mutable object the later study ticket will set.
- `useRevalidate.ts` — `useRevalidate(onFire)` = `useEffect(() => onRevalidate(onFire), [onFire])`; cleanup unsubscribes. Callers memoize `onFire`.
- `Shell.tsx` — renders `<Header>` + `<main>`, and owns the single visibility/bfcache listener: a `wasHidden` ref latch, `visibilitychange` sets the latch when hidden else calls `revalidate(false)`, `pageshow` calls `revalidate(event.persisted)`; `revalidate` consults `shouldRevalidate` from `src/shared/revalidate.ts` and, when true, clears the latch and calls `emitRevalidate()`. One `useEffect`, wired and unwired together.
- `Header.tsx` — nav links Map `/`, Study `/study`, Stats `/stats`, theme toggle, Sign out (the `/logout` fetch moved here from `App.tsx`). Each link is an `<a href>` whose `onClick` does `preventDefault()`+`navigate` only for a plain left-click (`button===0`, no modifier), so cmd/ctrl/shift/alt/middle-click keep native behavior. The active link gets `aria-current="page"`, a bold weight, and a separate absolutely-positioned accent-bar `<span>` (not a bottom border — the iOS Safari corner-bleed reason in `rationale.md`).
- `ThemeToggle.tsx` — initial theme read once from `document.documentElement.classList.contains("dark")`. On click it flips the `dark` class and the `theme-color` meta `content` (`#14171c`/`#f6f7f8`) immediately, then fires `POST /api/theme` (fire-and-forget, optimistic, mirroring the SvelteKit toggle). Two overlaid sun/moon SVGs cross-faded with Tailwind `transition-all duration-200` only — no JS timing, so the global `prefers-reduced-motion` CSS kill-switch collapses it unchanged.

New `src/client/pages/` — `Map.tsx` (exported as `CourseMap`, see deviation), `Study.tsx`, `Stats.tsx`: tiny placeholders, each calling `useRevalidate` with a `useCallback`-memoized counter bump and rendering the counter in `data-testid="revalidate-count"` — real subscription wiring a later ticket's real fetch replaces.

`src/client/App.tsx` — now the route switch: `usePath()`, a title `useEffect` keyed on `[path]` (`/`->"Course map", `/study`->"Study", `/stats`->"Your progress", else "Learn Japanese"), `/login` renders `<Login/>` bare, everything else renders `<Shell path={path}>` wrapping the right page.

### Tests and verify flow
- `test/server/http/cookies.test.ts` — `themeCookieHeader` describe: exact header string (no `HttpOnly`, `SameSite=Lax`, `Max-Age=31536000`), `Secure` only in production, reusing `withNodeEnv`.
- `test/server/http/app.test.ts` — `POST /api/theme` describe: valid `{theme:"dark"}` sets the cookie with the right attributes and returns `{theme:"dark"}`; missing/unknown coerces to light; cross-origin is 403 with no `set-cookie`.
- `tools/verify/flows/shell-theme.mjs` — new flow covering done-check steps 1-3 (header + SPA nav with no reload, theme toggle + reload persistence + cookie attributes via `Network.getCookies`, hidden->visible and bfcache revalidation of the counter), one screenshot per theme. Written only; not executed (see below).

## How it was proved
- `npm run typecheck`, `npm test` (202 pass, including the 5 new cases), `npm run lint`, `npm run build`, then `npm run gates` all green (`gates: ok`).

## Gate failures hit and how they were resolved (no gate was weakened)
1. biome format — `biome ci` flagged formatting in the new files. Resolved with `biome check --write` (formatting only).
2. biome lint `noShadowRestrictedNames` — a component named `Map` shadows the global `Map`. The ticket fixes the filename `Map.tsx`, not the export identifier, so I renamed the export to `CourseMap` (matches the "Course map" title) and kept the nav label "Map" and the filename. Renamed rather than suppressed.
3. knip unused export — the ticket asked for `export const THEME_COOKIE`, but it is only referenced inside `cookies.ts`, so the export is genuinely unused and knip is correct. I kept the named constant (the ticket's real intent: kill the hardcoded literal) but dropped `export`, making it module-local. This is the one intentional deviation from the ticket's literal wording.

## What could not be self-verified
- The browser-only done-checks (steps 1-5 driven through headless Chrome) were not executed: headless Chrome cannot start in this sandbox, per the task constraints. The flow `shell-theme.mjs` was written to the project's `run({cdp,log,shot,baseUrl,user})` shape and mirrors `auth.mjs`/`shell.mjs`, but `node tools/verify/drive.mjs all` was not run. Steps still needing a real browser: the client-side SPA navigation/aria-current/title updates, the optimistic toggle + server-paint-after-reload + 1-year cookie, the hidden->visible and bfcache revalidation, and the `prefers-reduced-motion` icon swap (done-check step 5, already covered by the existing global CSS kill-switch, so no new code to verify). These are proven at the unit level only (`shouldRevalidate` tests, theme endpoint tests, theme cookie header tests).
