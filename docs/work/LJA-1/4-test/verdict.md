All processes stopped (port 3099 free), working tree clean. I edited/committed/reverted nothing. Writing the verdict.

---

# Independent verification — `agent/LJA-1` (Sign in, sign out, page guard)

**Goal:** confirm an operator-created user can sign in, stay signed in, and sign out in the React version, and nobody reaches any other page without signing in — then try to break it.

## What I ran

- **`sh scripts/gates.sh`** → exit **0**, `gates: ok`. 197 `node --test` cases pass (report claimed 197, up from 158 — matches).
- **Built the client** (`npm run build`, exit 0) and **created a real user** (`npm run create-user`) on a throwaway `DATA_DIR`, then started the real server (`src/server/main.ts`) on `127.0.0.1:3099` and drove every done-check item over plain HTTP myself.
- Read the orchestrator's browser run at `.verify-evidence/orchestrator-drive.txt` (steps 1–7 + shell, all PASS, screenshots present).
- Read every changed source file and scanned the diff for escape hatches.

## What I found — all 8 done-check items pass live

| # | Check | Result |
|---|---|---|
| 1 | `/stats?range=30` signed out | 303 → `/login?next=%2Fstats%3Frange%3D30` ✓ |
| 2 | Wrong password | 400, `"Incorrect username or password."`, username field retained ✓ |
| 3 | Right password | `redirectTo:/stats?range=30`; cookie `HttpOnly; SameSite=Lax`; `Max-Age=86400` (1 day) without remember, `31536000` (1 year) with; `Secure` absent in dev; `Cache-Control: no-store` ✓ |
| 4 | `/login` while signed in | 303 → `/` ✓ |
| 5 | Sign out | cookie cleared (`Max-Age=0`), **session row deleted** (verified in SQLite: 4→3), `/` → 303 `/login?next=%2F` ✓ |
| 6 | Made-up `session` cookie | 303 `/login?next=%2F` **and** cookie cleared ✓ |
| 7 | `//evil`, `/\evil`, tab/newline in `next` | all → `/` (verified with real control bytes, not just the browser flow) ✓ |
| 8 | Cross-origin POST to login/logout | 403 for evil Origin, evil-host, **and missing Origin** ✓ |

**Adversarial probes the author didn't run, all held:** malformed JSON → 400; oversized body (>8 KB) → 400, no crash; the production tunnel case (`Origin: https://app.example` + `Host: app.example`, scheme differs, host matches) → **accepted** (host-compare, not scheme — exactly the ticket's nginx/Cloudflare constraint); same-scheme host mismatch → 403; `GET /logout` → no state change, guard applies; whitespace-padded username → trimmed and matched.

## Code vs. the author's claims

Design note and build report match the code: pure `routeForSession` guard runs **after** the asset bypass (assets stay unauthenticated); stale cookie cleared on every response branch; same-origin check collapsed into one `rejectCrossOrigin`. Schema/migrations untouched (not in the diff), so a SvelteKit-made DB keeps opening. No deviation found.

**Escape hatches:** no `any`, no non-null `!`, no `@ts-`/ignore suppressions. Four `as` casts, all sound boundary parses (two JSON-response casts, `req as AsyncIterable<Buffer>`, and `raw as Record<string, unknown>` after an object+null guard with per-field `typeof` checks). CLAUDE.md bars `any`/`!`/non-erasable syntax, not `as` — compliant.

## What I could not check

- **The real browser flow and the login page's pixel rendering** — headless Chrome can't start in this sandbox. I relied on the orchestrator's `drive.mjs all` run (steps 1–7 + shell PASS, screenshots saved) and reviewed `auth.mjs`/`Login.tsx` markup against the SvelteKit reference. The browser layer is covered by the orchestrator, not by me directly.
- **One unreachable edge (non-blocking):** `App.tsx`'s sign-out does `(await res.json()) as { redirectTo: string }` with no guard — a non-`redirectTo` body would navigate to `/undefined`. Not reachable in-browser (same-origin fetch always sends Origin, so logout never 403s and always returns `redirectTo`). The sign-out control is also an explicit stand-in for LJA-2's header, as the report states.

No processes left running (port 3099 free, background task stopped); working tree clean; I changed nothing in the repo.

VERDICT: PASS+NOTES
