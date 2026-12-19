# Course map

## Goal
The home page shows where the user is in the whole curriculum and sends them to study, exactly as the SvelteKit version does.

## Done-check (must be able to pass or fail)
On the running app, signed in:
1. `/` shows "Course map", "N due now · M new available" with the real counts, and a "Start studying" link to `/study`.
2. Chapters appear under the track headings Alphabet, Kanji, Vocabulary and Grammar, each heading once, in curriculum order (11 chapters, 50 units).
3. Each chapter shows its number (01…11), title, introduced/total and a progress bar. The chapter with the current unit is open and outlined; the others are closed.
4. Inside a chapter every unit shows its state (done, current with a "Current" pill and breathing dot, locked), kind, title, introduced/total and "N mature", joined by a path whose segments turn accent after a done unit. Screen readers get "Done" or "Locked" text.
5. After rating a card on another tab and coming back, the counts change (rolling to the new value).
6. With every unit introduced, the line reads "Every unit is done — nice work." and the last chapter is open.
7. The response for the page's data is `Cache-Control: no-store`.

## Proof wanted
- `npm run gates` output, green.
- A new flow `tools/verify/flows/map.mjs` checking steps 1 to 4 on a fresh user and step 5 after one rating, with screenshots, passing in `node tools/verify/drive.mjs all`.
- A test for the map data endpoint on a seeded test database.

## Known
- The progress and queue-count logic is already ported (chapter progress, queue counts) with tests. This ticket is the endpoint and the page.
- The look is the SvelteKit page on `main`: same Tailwind classes and tokens in `app.css`, the draw-down and breathe animations already defined there.
- Rolling numbers tween over 500 ms with an ease-out and always land on the exact count; with reduced motion they jump.
- The parity list's "Course map" section in `docs/react-rebuild/feature-inventory.md` is the full checklist.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
