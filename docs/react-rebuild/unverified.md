# Verifier notes merged past (React rebuild)

## LJA-1 Sign in, sign out and the page guard (PASS+NOTES)
- Verifier's sandbox could not start headless Chrome; browser flow and page rendering rely on the orchestrator's drive (passed, screenshots saved).
- App.tsx sign-out casts `/logout` JSON to `{ redirectTo: string }` unguarded; unreachable in-browser (moved to Header in LJA-2).

## LJA-2 The app shell: header, theme and revalidation (PASS+NOTES)
- Verifier could not run headless Chrome; relied on orchestrator drive.
- Done-check 4: only /study → "Study" title is driven; "/" → "Course map" and /stats → "Your progress" not live-proven (same TITLES map).
- Done-check 5 (reduced motion): verified statically from compiled CSS; no browser flow asserts it.
- Header.tsx signOut keeps the unchecked `as { redirectTo: string }` cast.

## LJA-3 Course map (PASS+NOTES, 3 attempts; approved after a manual preview)
- Done-check 6 (course-complete state) has no automated coverage; checked by hand on a finished-course preview.
- Done-check 4 "done" visuals (accent connector, muted dot) not live-exercised; checked by inspection + unit test of status.
- Attempts 1-2 failed the browser drive on the new map flow's own selectors (ambiguous "Start studying", duplicate tabular-nums spans); fixed in the flow.

## LJA-4 Study a card (PASS+NOTES; blocked once after 3 attempts, passed on the retry at attempt 3)
- Done-check 6 (kanji/vocab/grammar card faces) not driven on the running app: the verify queue is all kana. Typechecked and server-tested only.
- Done-check 7 (the three empty states) not driven on the running app; server flags unit-tested only.
- 200 ms slide / inert flip timing and reduced-motion collapse present in code, not measured.
- StudyCard.tsx per-kind casts (e.g. `(front as { char: string }).char`) are not type-checked, because CardFront/CardBack are non-discriminated unions; sound given the data contract.
- First run: builder attempts 1-2 ended before committing (it backgrounded a helper in headless mode); attempt 3 failed shell-theme revalidation on the new Study page and a study flow that assumed あ was unrated after the map flow rated it.

## LJA-5 Stats page (PASS, 2 attempts)
- Clean PASS. Verifier remarks: browser flows relied on the orchestrator drive (no headless Chrome in its sandbox); month-label spacing proven structurally + unit test, no screenshot diff.
- Pre-existing: useAuthedJson's 401 handler redirects to /login without ?next= (Map behavior kept), unlike the server page guard.
