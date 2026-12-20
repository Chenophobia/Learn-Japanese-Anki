# Stats: best streak and accuracy trend

## Goal
The Stats page shows the user how their streak and their accuracy are going over time, not only today's numbers.

## Done-check (must be able to pass or fail)
On the running app, signed in, on `/stats`:
1. Next to the existing Day streak there is a Best streak: the longest run of consecutive days with at least one review, ever, counted with the same day boundary as the existing streak and heatmap. When the current streak equals the best, the page says so.
2. A new "Accuracy" section shows a chart of daily accuracy for the last 30 days on which the user reviewed (days without reviews are skipped, not drawn as zero). Accuracy for a day is the share of that day's reviews not rated Again, as a percentage.
3. Each point can be read: hovering or focusing it shows the date, the accuracy and the number of reviews that day. The chart has a text alternative that states the latest day's accuracy, the average over the days shown and the trend.
4. Under the chart one line compares the average of the last 7 study days with the 7 before, for example "84% over your last 7 study days, up from 78%". With fewer than 14 study days it compares what there is, or says there is not enough yet.
5. A user with no reviews sees an empty state in the Accuracy section instead of a chart, and Best streak shows 0.
6. The chart and section use the page's existing tokens, work in light and dark theme, and fit at 320 px wide without sideways scrolling.
7. The rest of Stats (heatmap, Day streak, Retention, by-chapter progress) is unchanged.
8. Loading Stats changes nothing in the database.

## Proof wanted
- `npm run gates` output, green.
- Tests on a seeded test database: best streak across a gap, current equal to best, accuracy per day from mixed ratings, days without reviews skipped, the 30-day limit, the 7-against-7 comparison including fewer than 14 days, and no reviews at all.
- The stats flow in `tools/verify/flows/` extended, passing in `node tools/verify/drive.mjs all`, with screenshots of the new section in light and dark theme at desktop width and at 320 px.

## Known
- The person was offered "a daily streak and accuracy trend, added to the existing stats page" and asked for it to be built. A Day streak is already on the page, so the new parts are the best streak and the trend.
- The real user last reviewed in August, on about two weeks of days. That is why the trend counts study days, not calendar days: the last 30 calendar days would be empty for them.
- Ratings are Again, Hard, Good, Easy (1 to 4). The existing Retention figure counts Hard and better as recalled; accuracy follows the same rule.
- No chart library: draw it with what the app already has.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Never write to, reset or change any user's progress.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
