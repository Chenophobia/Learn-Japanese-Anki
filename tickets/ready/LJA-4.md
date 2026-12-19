# Study a card

## Goal
A user can study their queue in the React version: see a card, flip it, rate it, and move to the next, with the same scheduling, keyboard use and safety as before.

## Done-check (must be able to pass or fail)
On the running app, signed in as a fresh user:
1. `/study` shows the unit title, a "New" pill, "N due · M new", and the first hiragana card (あ) face up.
2. "Show answer (space)" or the space bar flips the card in 3D and shows the romaji and mnemonic. The hidden face is `inert` and `aria-hidden`.
3. Four buttons, Again, Hard, Good and Easy, each show an interval label (like `<1m` or `10m`). Keys 1 to 4 press them after the answer is showing, and do nothing before it, inside a text field, with a modifier key or on key repeat.
4. Rating Good moves to the next card, which arrives face down; the counts update. A second click while the first rating is being sent does nothing.
5. Posting a rating for a card that is not the one the server would serve now returns 409 with "That card already moved on — showing your current card.", and the page shows the current card.
6. Kanji, vocab and grammar cards show their own front and back fields.
7. When the daily new cards run out and nothing is due, the page shows "Next card at <time>" (in the viewer's time zone) if a learning card comes back later today, "Done for now" otherwise, and "Every card, learned" when the whole curriculum is introduced, each with a link to the map.
8. Hiding and showing the tab while an answer is revealed keeps the card revealed.

## Proof wanted
- `npm run gates` output, green.
- A new flow `tools/verify/flows/study.mjs` covering steps 1 to 5 and 8, with screenshots of a card front, back and the next card, passing in `node tools/verify/drive.mjs all`.
- Server tests for the study endpoint and the rating endpoint, including the 409 case and invalid ratings (anything but 1 to 4, a non-integer card id).

## Known
- The queue, scheduler and interval previews are ported with tests. This ticket is the endpoints and the page.
- The card slides: the old one out to the left and the new one in from the right, 200 ms each, the new one waiting for the old to clear; zero with reduced motion. The rating bar stays at the bottom in the thumb zone and respects the safe area.
- Rating colours come from the `again`, `hard`, `good` and `accent` tokens.
- The study page must set the shared "rating in flight" and "answer revealed" flags from the shell ticket, and clear them when it unmounts or a request fails.
- The reasons for the 409 check, the reveal reset and the card layout are in `docs/react-rebuild/rationale.md`. The full checklist is the "Study" section of `docs/react-rebuild/feature-inventory.md`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
