# Talk works on iPhone and iPad

Depends on: LJA-23

## Goal
On a phone or an iPad the Talk page works like a messaging app. The talk fills the screen, the text box and its buttons stay at the bottom, typing never zooms the page, and holding the microphone keeps recording while the thumb moves a little.

## Done-check (must be able to pass or fail)
Use LJA-23's device helper, with touch on, at 320x568, 375x667, 390x844, 844x390, 820x1180 and 1180x820. Use the same stand-in Claude, VOICEVOX and Whisper servers and fake microphone as the `talk` flow. Signed in, light and dark theme:
1. With a started talk of at least six lines, the text box, Hold to talk and Send are fully on screen at the bottom of the screen without scrolling the page: their bottom edge is within 16 px of the screen's bottom edge plus the bottom safe-area inset. The talk fills the height between the title row and that row and scrolls on its own. When a new line arrives, the newest line is in view.
2. Before a talk starts, every starter is fully on screen or reachable by scrolling, and the page is no wider than the screen.
3. The text box's font size is at least 16 px at every size.
4. Holding Hold to talk changes neither the row's width nor the button's: Send and the text box stay fully on screen and do not move while the button shows the recording time or the listening state.
5. With touch, pressing Hold to talk and moving the finger up to 30 px in any direction while holding keeps recording: there is no pointer cancel and the recording state stays on. Letting go sends the clip, and the stand-in's text appears as the user's line. A long press selects no text and opens no menu: the button ignores `contextmenu` and `selectstart`, and has no iOS touch callout.
6. The title row (Talk, End and review, the sound toggle and New talk) fits on screen at 320 and 375 px without the page getting wider. End and review and New talk each have a touch area of at least 44 by 44 px. The size of the sound toggle and of the speaker buttons beside lines belongs to LJA-26, not here.
7. The talk end review is fully readable at every size, with no text cut off and no side scroll.
8. Everything the existing `talk` flow checks still passes.

## Proof wanted
- `npm run gates` output, green.
- A new flow `tools/verify/flows/responsive-talk.mjs` using `tools/verify/lib/devices.mjs`, passing in `node tools/verify/drive.mjs all`, covering steps 1 to 7, with screenshots of a six-line talk, the recording state and the review at 390x844, 844x390, 820x1180 and 1180x820.
- The report says that no real Claude, Whisper or VOICEVOX was called.

## Known
- Measured on 2026-12-21 with touch emulation at every size. A touch hold on Hold to talk that moves 12 px in small steps fires `pointercancel` and `pointerleave`, so the recording stops. A real thumb always moves that much.
- The text box is 14 px. iOS Safari zooms the page in when a text box under 16 px gets focus, and the page stays zoomed afterwards.
- At 390x844, "Recording 2s" is wider than "Hold to talk" and pushes Send partly off the screen.
- The talk scrolls inside a box capped at 60% of the screen's height, and the text box sits right under it, mid-screen on tall phones and iPads.
- Headless Chrome cannot show the on-screen keyboard. On iOS the keyboard covers the lower part of the page, and Safari scrolls a focused text box into view if it is part of the page's normal flow or sticks to it.
- The talk's own buttons and lines are on this page. The sound toggle and speaker buttons are shared with Study and Practice.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Do not touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.
- Do not change the server's talk, transcribe, speech or review endpoints.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
