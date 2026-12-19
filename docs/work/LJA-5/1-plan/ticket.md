# Stats page

## Goal
The user can see how their study is going: streak, retention, counts, a year of activity and progress by chapter, as in the SvelteKit version.

## Done-check (must be able to pass or fail)
On the running app, signed in:
1. A fresh user sees "Your progress", the empty-state line, a streak of 0 with "Study today to start one", retention "—" with "Not enough graduated reviews yet", and five tiles (Learned, Mature, Young, Due today, Due tomorrow) at 0.
2. After rating some cards, "N cards learned so far" (singular for one), the streak is 1 with "First day — keep it up", and the tiles match the database.
3. The heatmap draws 53 columns of 7 days ending on the Saturday on or after today (UTC), with today ringed, Mon/Wed/Fri labels, month labels that never overlap, and a Less/More legend. On a 375 px wide window it scrolls sideways and starts scrolled to the right edge. A screen-reader-only summary gives the total reviews and one line per active day.
4. "By chapter" lists all 11 chapters with a mature/young/not-started bar, introduced/total and mature count. Chapters with started units are open and list only those units; untouched ones say "No cards started in this chapter yet."
5. The page's data response is `Cache-Control: no-store`.

## Proof wanted
- `npm run gates` output, green.
- A new flow `tools/verify/flows/stats.mjs` checking steps 1 to 4 (step 3 at desktop and 375 px), with screenshots, passing in `node tools/verify/drive.mjs all`.
- A test for the stats endpoint on a seeded test database.

## Known
- Stats, the heatmap window and the month-label rule are ported with tests. This ticket is the endpoint and the page.
- Heat cell shades use the `heat-0` to `heat-4` tokens: 0 for no reviews, then quarters of the busiest day.
- The full checklist is the "Stats" section of `docs/react-rebuild/feature-inventory.md`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
