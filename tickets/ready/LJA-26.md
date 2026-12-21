# Every control is easy to tap with a finger

Depends on: LJA-23

## Goal
On a phone or an iPad every button, toggle and checkbox outside the top menu and the Talk composer is comfortable to hit with a finger, and the Practice controls fit a small phone neatly.

## Done-check (must be able to pass or fail)
Use LJA-23's device helper, with touch on, at 320x568, 390x844 and 820x1180. Signed in with studied kana and vocabulary, in the light and the dark theme:
1. Every button, link, checkbox and toggle on `/` (with a chapter opened), `/study` (front and back), `/practice` (Cards, Listening and Sentences, with the topic picker open) and `/stats` has a touch area of at least 44 by 44 px. The point at each control's centre hits that control. The drawn shape may stay smaller than its touch area. The cells of the activity heatmap and the bars of the accuracy chart are left out.
2. That covers in particular the automatic sound toggle and the speaker buttons, on `/talk` as well, the Cards, Listening and Sentences switch, the topic picker's shortcuts (All, None, Kana, Kanji, Vocab, Grammar), every chapter and topic checkbox (the whole row is its touch area), Weak spots, and Start studying.
3. No two touch areas overlap: at the centre of each control, and 20 px in from each of its four edges, the point hits that control.
4. At 320, 375 and 390 px the mode switch, the topic picker and Weak spots fit on screen with the page no wider than the screen, and no topic or chapter name is cut off in the open picker except with an ellipsis on one line.
5. At 1180x820 with touch off (a mouse), the pages look as they do today apart from these sizes: the same layout and the same order of controls.
6. The existing `map`, `study`, `practice`, `practice-listening`, `practice-sentences`, `practice-weak-spots`, `stats` and `talk` flows still pass.

## Proof wanted
- `npm run gates` output, green.
- A new flow `tools/verify/flows/responsive-touch.mjs` using `tools/verify/lib/devices.mjs`, passing in `node tools/verify/drive.mjs all`, covering steps 1 to 5. It lists any control under 44 px with its name and size when it fails. Screenshots of the open topic picker and the study back at 390x844 and 820x1180.

## Known
- Measured on 2026-12-21 at 390x844 with touch emulation: the automatic sound toggle and speaker buttons are 32x32, the mode switch 32 tall, the topic picker shortcuts 26 tall, the checkboxes 13x13, and Start studying 36 tall. The rating buttons and the listening choices are already large enough.
- Whether `(pointer: coarse)` matches under Chrome's touch emulation needs checking before the flow relies on it.
- The top menu belongs to LJA-23, and the Talk page's own buttons and text box to LJA-25.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Do not touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
