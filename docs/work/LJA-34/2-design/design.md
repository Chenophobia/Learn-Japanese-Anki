# LJA-34 design
## Found
- `liveCall.ts`: `connecting` has `deadline: null` until `getUserMedia` answers, so it waits for ever.
- Any rejection becomes `mic-refused`, including the TypeError when `navigator.mediaDevices` is missing.
- A late grant is already switched off, and `end` acts once.
## Shapes considered
- A second timer pair beside the deadline: two more to clear, against the one-timer rule.
- `navigator.permissions.query`: Safari does not always say in advance, so the delay is needed anyway.
- An `asking` phase of its own, checked by the existing tick. Chosen.
## Chosen
- `Phase` gains `asking { pressedAt }`. `connecting.deadline` becomes a plain number.
- After 500 ms the page shows the line (by 750 ms with a 250 ms tick). After 60 s it ends as `mic-unanswered`.
- `microphoneEnd(error)` in `shared/call.ts` maps the error name to an ending through a table.
- No `navigator.mediaDevices`: `startCall` ends at once, before it creates anything.
## Second try: CI failed on a card, not on Talk
Written after the fix was in; the measurements came first.
- Found: at 320x568 a Practice card is 133px tall. A two-line vocabulary meaning ends 15px below it.
  This is on `main` too. CI's fonts wrap "to wear (on the upper body)", a Mac's do not, and the deck is random.
- Considered: rerun CI (the fault stays); smaller meaning text (harder to read); drop romaji (loses content).
- Chosen: on `compact` screens, the card's smallest padding and no gaps on the answer side. 22px freed.
- It stays in this ticket because done-check 8 cannot hold while it fails by chance.
## Removed or simplified
- The `null` deadline and its check in `tick`.
- The talk flow's refused-microphone check moved beside the other microphone checks.
- Card fix: nothing to delete; it takes spacing away and adds no element.
## Files
`src/client/call/liveCall.ts`, `src/shared/call.ts`, `src/client/pages/Talk.tsx`, `test/shared/call.test.ts`,
`src/client/components/StudyCard.tsx`, `docs/explanation/rationale.md`,
`tools/verify/lib/call.mjs`, `tools/verify/flows/{talk,responsive-talk,responsive-cards,update}.mjs`.
## Risks
- A granted microphone slower than 500 ms shows the line briefly.
- The held question is faked in the test page. Real Safari and iPhone prompts cannot be driven here.
- The card spacing also changes on landscape phones (`compact` covers heights under 500px).
