# LJA-16 design: best streak and accuracy trend

## Found
`userStats` computes `streak` from the heatmap-windowed day set, falling
back to a full-history query only past the window edge (`pastDaysInWindow`)
— a two-pass optimisation. Day boundary is UTC-calendar-day throughout.
`retention` already treats rating >= 2 as "recalled". No SVG/canvas chart
exists; the heatmap is plain CSS grid cells, and no chart library is
allowed. `src/shared/heatmap.ts` is the precedent for pure, tested
presentation logic shared between server and client.

## Shapes considered
7-vs-7 and the chart's text summary: server-side vs. pure functions over
`accuracyByDay` in a new `src/shared/accuracy.ts` (chose the latter —
independently unit-testable, keeps `stats.ts` to data only). Tooltip:
per-bar floating tooltip vs. one live status line below the chart. Chose
the status line — simpler, keyboard-accessible, no absolute positioning
to fit at 320px.

## Chosen
`bestStreak` = longest run in the full-history day set `streak` already
needs. `accuracyByDay`: last 30 distinct study days, `accuracy` as a 0..1
fraction, unfiltered by card state. `src/shared/accuracy.ts`:
`studyDayComparison` shrinks the 7-vs-7 window to `floor(n/2)` below 14
study days, "insufficient" below 2. Client top row becomes 3 tiles (Day
streak, Best streak, Retention); new Accuracy section sits above the
Learned/Mature/... row.

## Removed or simplified
Removed the two-pass streak optimisation: `bestStreak` always needs the
full-history day set, so computing `streak` from that same set drops
`pastDaysInWindow` and its conditional re-query. Updated the now-stale
rationale.md line this touches. Files: `stats.ts`, `api.ts`,
`accuracy.ts` (new), `Stats.tsx`, `rationale.md`, `stats.test.ts`,
`accuracy.test.ts` (new), `stats.mjs`.

## Risks
The "below 14 study days" 7-vs-7 shrink generalises an ambiguous ticket
rule. The status-line tooltip trades per-point hover for simplicity.
