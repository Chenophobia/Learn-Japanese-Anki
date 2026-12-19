# LJA-5 design: stats page

## Found

`userStats` (src/server/stats.ts) and `chapterProgress` (src/server/progress.ts) already
compute everything the page needs, with tests. `heatmapRange` and `monthLabelColumns`
(src/shared/heatmap.ts) already exist and are tested. `heat-0`..`heat-4` CSS tokens already
exist in app.css. `Stats.tsx` is a placeholder; `/stats` is already routed and in the header.
Missing: the `/api/stats` endpoint, the real page, and the per-cell heatmap grid (date →
column/row/shade), which no existing code builds.

## Shapes considered

1. Build the 53x7 grid inline in `Stats.tsx` from `reviewsByDay`.
2. Add a pure `heatmapCells(reviewsByDay, now)` function to `src/shared/heatmap.ts`,
   returning one row per day with `{date, count, level, column, row, isToday}`, plus a
   `monthByColumn(now)` helper for month labels.

Chose (2): the grid math (day→column/row, count→quartile shade) is exactly the kind of pure,
date-sensitive logic the window/month-label functions already are, and it's unit-testable the
same way, matching `test/shared/heatmap.test.ts`'s existing style. Keeping it in `Stats.tsx`
would make the component untestable without the browser.

For "by chapter", reuse `ChapterProgress`/`UnitProgress` as-is (they already carry `mature`,
`introduced`, `total` per unit and chapter); the three-part bar is a small presentational
component computing `young = introduced - mature` and `notStarted = total - introduced`.

## Files touched

- `src/shared/heatmap.ts` (+ its test): `heatmapCells`, `monthByColumn`, `HeatCell` type.
- `src/server/http/app.ts`: `GET /api/stats` → `{ stats, chapters }`.
- `test/server/http/app.test.ts`: endpoint test.
- `src/client/pages/Stats.tsx`: full page — tiles, heatmap, by-chapter accordion.
- `tools/verify/flows/stats.mjs`: new verify flow.

## Risks

- Exact empty-state/caption copy isn't specified beyond the literal strings the done-check
  quotes ("Study today to start one", "First day — keep it up", "Not enough graduated
  reviews yet"); I'm free to choose the rest and do.
- Tailwind's content scanner needs literal class strings, so heat shades and the tri-bar use a
  static lookup array, not a template literal.
- Headless-Chrome flows aren't runnable in this sandbox; the orchestrator runs
  `tools/verify/drive.mjs all` afterward.
