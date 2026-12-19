# LJA-4 design: Study a card

## Found
`queue.ts`/`scheduler.ts` are groundwork: `nextQueueItem`, `queueCounts`, `nextDueTime`,
`currentUnitId`, `recordReview`, `previewRatings` all exist and are tested. The SvelteKit
original (`main`: `study/+page.server.ts`, `+page.svelte`, `Card.svelte`, `study-state.svelte.ts`)
is the exact behavior to port; `rationale.md` covers the 409 re-derive, reveal-reset-on-cardId,
and shared in-flight/revealed flags. React already has `revalidationFlags` wired into
`Shell.tsx`/`shouldRevalidate` — nothing to add there. `Map.tsx` is the template for a
fetch-on-mount + `useRevalidate` page over a `GET /api/...` route next to `handleMap`.

## Shapes considered
- Empty-item response: SvelteKit omits `curriculumFinished`/`laterToday` when an item exists.
  I always include both (`false`/`null`) so the client type has no optional fields to narrow.
- Slide transition: no animation library installed. Plain CSS transitions driven by a small
  `enter`/`idle`/`leave` state machine local to `Study.tsx`, same 200 ms/`motionDuration`
  numbers as Svelte's `fly`, rather than adding a dependency.

## Files to touch
- `src/server/scheduler.ts`: export `RatingPreview`.
- `src/server/http/app.ts`: `handleStudy` (GET `/api/study`), `handleRate` (POST
  `/api/study/rate`), same auth/origin/no-store conventions as `handleMap`/`handleTheme`.
- `src/client/components/StudyCard.tsx` (new): flip card, per-kind faces, `inert`/`aria-hidden`.
- `src/client/pages/Study.tsx`: rewrite — fetch, keyboard handling, rating bar, slide, empty
  states, revalidation flags.
- `test/server/http/app.test.ts`: GET/POST cases incl. 409, 400s, empty states.
- `tools/verify/flows/study.mjs` (new).

## Risks
- Headless Chrome is blocked in this sandbox, so the slide/flip/`inert` behavior and the
  verify flow itself are written but unexecuted here.
- Keyboard-shortcut edge cases (modifiers, repeat, inside a field) are easy to get subtly
  wrong without a browser; ported the Svelte `onKeydown` logic closely to limit that risk.
