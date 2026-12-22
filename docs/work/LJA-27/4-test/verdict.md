I have everything I need. No processes are running and no ports are held.

## Independent verification of LJA-27

### What I ran
- `sh scripts/gates.sh` → **green**: typecheck, biome, no-comments, unknown-data, knip, jscpd, and `npm test` (1128/1128 pass).
- `node scripts/check-docs.mjs` → `docs: ok (11 pages)`.
- `git diff main...HEAD` read in full (TSX, CSS, three verify flows, `devices.mjs`, docs).
- The project check: I **cannot** start headless Chrome in this sandbox, so I read the orchestrator's out-of-sandbox run in `.verify-evidence/orchestrator-check.txt` → **`drive: 18 flow(s) passed`, `exit 0`**, and confirmed each done-check against its lines.

### What I found
- **All seven done-checks hold on the running app** per the orchestrator run. `responsive-cards` now measures real geometry (the round-6 `rectOf` fix returns a plain object, so the 120px floor and the containment sweep actually bite) and passes at all seven sizes in light and dark; `responsive-talk` asserts 44×44 + no-overlap + placeholder-fits across 320/375/390/844 and 820x1180/1180x820; `responsive-touch` confirms Sign in and the "Keep me signed in" row at 320/390/820.
- **Typing is clean.** The diff adds only Tailwind strings, one optional `extraBack?: ReactNode` prop threaded through `CardStack`/`StudyCard`, and a plainly-typed `showingPracticeRound` boolean. No `any`, no `!`, no `as`, no `ts-ignore`/`ts-expect-error`. The `.mjs` evalExpr strings use `?.` safely.
- **No comments** added to any TS/TSX or `.mjs`.
- **Subtract-before-add holds.** The standalone missed-count block is removed and folded into the new `extraBack` slot; the `:last-child` positional exemption is replaced by the `data-card-overflow` marker (no old positional logic left); the fragile `-mx-4`/`sm:-mx-6` cancel-main's-padding approach is replaced by the viewport-relative full-bleed. Each face's trailing line is marked once; the alignment wrapper reuses `main`'s own formula rather than inventing a parallel one.
- **Docs match the code.** The rationale entries describe exactly what the diff does (`safe_center`/`overflow-y-auto`, `data-card-overflow`, `extraBack`, `compact` vs `short`, the duplicate `AutoPlayToggle`, side insets shared by `main` and the bar, `w-screen`/`calc(50% - 50vw)` with the inner aligning wrapper, Talk's `min-h-11` and "Type here"). CHANGELOG line reflects the user-visible result and ends `(LJA-27)`.

### Minor note (non-blocking)
At landscape heights Practice shows two `AutoPlayToggle` controls: the original lives in a `<p>` made `short:sr-only` (visually hidden but still keyboard-focusable), and a visible duplicate renders via `short:flex`. A keyboard user on a landscape phone can tab to the hidden copy. This is a deliberate, documented tradeoff (round 10's nested merge broke the toggle's own 44px target; `short:sr-only` was chosen to keep the summary text in `innerText` for `readSelectionCount`/`readWeakCount`), it breaks no done-check, and `responsive-touch` doesn't exercise landscape. Worth a glance if the app ever grows keyboard-nav tests.

### What I could not check
- I could not drive the browser myself (sandbox blocks headless Chrome); the done-check evidence is the orchestrator's run, not my own. Screenshots named in "Proof wanted" I did not open.

CHECK done-check 1: PASS - `responsive-cards`'s `assertCardContent` containment sweep passed on study and practice-cards at 844x390 and 667x375 in both themes.
CHECK done-check 2: PASS - the 120px floor, `assertBarAnchored`, and the permitted `short`/`compact` hiding of the two credit lines all passed at both landscape sizes.
CHECK done-check 3: PASS - the same card checks passed at 320x568, 375x667, 390x844, 820x1180 and 1180x820.
CHECK done-check 4: PASS - `responsive-talk` asserted 44×44, no overlap and placeholder-fits at 320/375/390/844 and 820x1180, all green.
CHECK done-check 5: PASS - `responsive-touch` confirmed Sign in and the remember row ≥44px and hit at centre at 320/390/820.
CHECK done-check 6: PASS - `responsive-cards`/`responsive-touch` desktop-mouse checks at 1180x820 passed with today's layout.
CHECK done-check 7: PASS - `node tools/verify/drive.mjs all` reported 18 flows passed including all seven named flows.
CHECK typing: PASS - adds no `any`, non-null assertion, type assertion or ts-ignore/ts-expect-error; only an optional `ReactNode` prop and a boolean.
CHECK comments: PASS - the diff adds no comment to any TypeScript, TSX or `.mjs` file.
CHECK subtract: PASS - removed the standalone missed-count block and the positional `:last-child` exemption, and replaced the padding-cancel margin with a simpler viewport formula, before adding.
CHECK lean: PASS - no near-duplicate of existing code except the deliberate, documented landscape `AutoPlayToggle` copy noted above; no dead code left by gates or review.
CHECK notes: PASS - the design note and build report describe the real mechanisms (verified against the diff line by line).
CHECK docs: PASS - CHANGELOG and `rationale.md` match the code, `check-docs` passes, and no page is made untrue or left incomplete.

VERDICT: PASS+NOTES
