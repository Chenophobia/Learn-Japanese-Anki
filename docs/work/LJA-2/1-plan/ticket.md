# The app shell: header, theme and coming back to the tab

## Goal
Every signed-in page has the same header, a theme toggle that never flashes the wrong theme, and data that refreshes when the user comes back to the tab.

## Done-check (must be able to pass or fail)
On the running app, signed in:
1. The header shows Map, Study and Stats, plus the theme toggle and Sign out. The link for the current page is bold, has `aria-current="page"` and an accent bar under it. Clicking a link changes the page without a full reload.
2. The theme toggle switches light and dark at once. After a reload the chosen theme is on `<html>` in the first HTML the server sends (before any script), and `theme-color` is `#14171c` for dark and `#f6f7f8` for light. The `theme` cookie lasts a year.
3. Hiding the tab and showing it again reloads the current page's data. A back-forward cache restore does the same.
4. Each page has its title: "Course map" on `/`, "Study" on `/study`, "Your progress" on `/stats`.
5. With `prefers-reduced-motion: reduce`, the theme icons swap with no animation.

## Proof wanted
- `npm run gates` output, green.
- A new flow `tools/verify/flows/shell-theme.mjs` that checks steps 1, 2 and 3, with a screenshot in each theme, passing in `node tools/verify/drive.mjs all`.
- Tests for the revalidation decision (the existing `shouldRevalidate` rule) and the theme endpoint.

## Known
- The SvelteKit version on `main` is the reference: its layout, theme toggle and revalidation wiring.
- The groundwork server already paints the theme from the cookie into the HTML. The theme endpoint, the toggle and the header are missing.
- Revalidation must not run while a rating is being sent or while a study card's answer is showing unrated. The study page arrives in a later ticket; this ticket provides the shared flags it will set, defaulting to "not busy".
- The pages for `/`, `/study` and `/stats` may be placeholders here; later tickets fill them.
- The reasons behind the nav bar shape and the server-side theme are in `docs/react-rebuild/rationale.md`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
- No client-side router dependency is needed; add one only if the design note says why.
