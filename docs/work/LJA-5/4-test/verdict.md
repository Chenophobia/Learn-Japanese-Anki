Everything checks out. Let me write the verdict.

---

## Independent verification — LJA-5 (Stats page)

**Goal:** confirm the branch delivers the stats page (streak, retention, counts, year heatmap, by-chapter progress) matching the ticket's done-check, without editing anything.

### What I ran
- `sh scripts/gates.sh` → **exit 0**, green: typecheck (strict), biome ci, no-comments, knip, jscpd, `node --test` **224/224 pass**.
- Read `.verify-evidence/orchestrator-drive.txt` (the orchestrator's `node tools/verify/drive.mjs all`, since headless Chrome can't start in the sandbox) → **all 6 flows PASS, exit 0**. The `stats` flow proves done-check steps 1–4 on the live app: fresh empty state (streak 0 / "Study today to start one", retention "—" / "Not enough graduated reviews yet", five tiles at 0); after one rating "1 card learned so far" (singular), streak 1 / "First day — keep it up", tiles matching the DB; 53 columns × 7 ending on a Saturday with today ringed, Mon/Wed/Fri labels, 12 non-overlapping month labels, Less/More legend, sr-only summary; 375 px scrolls and starts at the right edge; 11 chapters, exactly 1 started chapter open with its 1 started unit, the other 10 placeheld.
- **My own HTTP run the author didn't make** (real server on a throwaway DB + seeded user): anonymous `GET /api/stats` → 401 `{error:"Unauthorized"}`; login → authed `GET /api/stats` → 200 with **`Cache-Control: no-store`** (done-check #5), full stats shape, fresh user all-zero/null, empty `reviewsByDay`, **11 chapters** each carrying `units/introduced/total/id/title`; `POST /api/stats` → 404 (not routed, no 500); repeat GET still `no-store`. All PASS.

### What I found
- **Code matches the design note and build report.** `Stats` exported from `src/server/stats.ts`; `/api/stats` returns `{stats, chapters}` from the already-tested `userStats`/`chapterProgress`; `heatmapCells`/`monthByColumn` added as pure, unit-tested functions; `DisclosureChevron` and `useAuthedJson` extracted and used by both Map and Stats; the generic revalidate-count probe moved onto `Shell` and the stale `/stats` navigation removed from `shell-theme.mjs`. The shell-theme flow still passes, confirming that move.
- **Escape hatches are sound.** The only assertions added: `as HeatLevel` (result of a `min(4,max(1,ceil…))` clamp — always integer 0–4), `week[0] as HeatCell` / `months[col] as number` (every one of the 53 columns is fully populated with 7 cells and `months` has 53 entries, so the indices are always defined; `noUncheckedIndexedAccess` forces the assertion). No `any`, no non-null `!`, no `@ts-` directives, no comments, `.ts` import extensions throughout.
- **DB/schema/deploy untouched**; `heat-0`..`heat-4` tokens and `bg-heat-*` utilities pre-exist in `app.css`.

### What I could not check
- The browser flows themselves (headless Chrome blocked in the sandbox, as expected) — I relied on the orchestrator's sanctioned `orchestrator-drive.txt`, which passed. Pixel-level month-label spacing has only the unit-tested `monthLabelColumns` guarantee plus the flow's structural non-overlap check, no screenshot diff.
- Minor, non-blocking: `useAuthedJson`'s 401 handler redirects to `/login` without a `?next=`, unlike the server page-guard. This is the pre-existing Map behavior preserved verbatim, not introduced here, and outside the done-check.

I started one server process in my HTTP run; its `finally` stopped it and `pgrep` confirms none is left.

VERDICT: PASS
