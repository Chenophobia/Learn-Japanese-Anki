`ps` enumeration is blocked by the sandbox (expected), but every command I launched ran to completion — the gates task finished (exit 0), `node --test` tore down its servers in `after`, and I started no persistent server. Git tree is clean, no forbidden paths touched.

---

# Independent verdict — LJA-2 (app shell, theme, revalidation)

**Goal:** every signed-in page shares one header, a theme toggle that never flashes the wrong theme, and data that refreshes when the user returns to the tab.

## What I ran
- `sh scripts/gates.sh` → **exit 0**, `gates: ok`, **202 tests pass** (includes the 5 new theme/cookie cases and the 6 `shouldRevalidate` cases).
- Read the orchestrator's browser drive at `.verify-evidence/orchestrator-drive.txt` → **3/3 flows pass**; `shell-theme` drives done-check steps 1–3 (header + aria-current, SPA nav with no reload, optimistic toggle, server paint + cookie attributes via `Network.getCookies`, hidden→visible and bfcache revalidation).
- My own independent HTTP break-tests against a real server (6, **all pass**): malformed JSON → `400` with no `set-cookie`; oversized body (>8 KB) → `400`, no cookie; `GET /api/theme` is not the endpoint (falls through to routing); a dark cookie set by the endpoint round-trips into the server-painted `class="dark"` / `#14171c`; numeric and array bodies coerce to `light` without crashing.
- Verified done-check **step 5** empirically: inspected the compiled CSS (`build/client/assets/index-DSlYiGPa.css`). The `prefers-reduced-motion` reset is **unlayered**, while the toggle's `duration-200` lives in `@layer utilities`. Unlayered rules beat layered ones regardless of specificity, so the kill-switch collapses the icon swap. The author's "no new JS branch needed" claim is **sound**.

## What I found
- **Code matches the design note and report.** The pub/sub bus, the single visibility/bfcache listener in `Shell`, the `useSyncExternalStore` router, server-side `themeCookieHeader` + `POST /api/theme`, and the accent-bar `<span>` (not a border) are all as described.
- **The one escape hatch is sound.** `(body as Record<string, unknown>).theme` in `handleTheme` is guarded by `typeof body === "object" && body !== null`; arrays index to `undefined` → `light`, which my array test confirmed. No `any`, no non-null `!`, `.ts` import extensions throughout; gates enforce the rest.
- **The one deviation is honest and correct.** `THEME_COOKIE` is module-local rather than exported, because knip would flag the unused export — the author explains this and it kills the hardcoded literal as the ticket intended. No gate was weakened; no forbidden file (`gates.sh`, `biome.json`, `tsconfig`, `knip.json`, `.github/`, `drizzle/`, `deploy/`, `data/`) is touched.

## What I could not check
- The browser-driven steps (SPA nav/aria-current/title, optimistic toggle + reload paint, hidden→visible/bfcache) — headless Chrome can't start in this sandbox. I rely on the orchestrator's drive, which exercised and passed all of them.

## Notes (minor, non-blocking)
1. **Done-check step 4 is only partly live-proven.** The flow asserts `/study` → "Study", but the "/" → "Course map" and "/stats" → "Your progress" titles aren't driven anywhere. The mechanism is one uniform `TITLES` map, so risk is low, but those two titles have no live proof.
2. **Step 5 has no flow coverage.** I verified the CSS mechanism statically; no browser flow asserts it. The ticket only required the flow to cover steps 1–3, so this is within scope — just flagged.
3. `signOut` in `Header.tsx` asserts the `/logout` response shape with `as { redirectTo: string }` (unchecked). It matches the server contract and is the same pattern moved from `App.tsx`; cosmetic only.

None of these blocks shipping; the done-check passes on the running app per the orchestrator's drive plus my HTTP runs.

VERDICT: PASS+NOTES
