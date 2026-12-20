# LJA-14 design: Practice topic picker

## Found
A "topic" is a `units` row (chapter → unit → cards, `src/server/db/schema.ts`). "Learned" is already
defined (LJA-8) as "has a row in `user_cards`". Today `src/server/practice.ts` filters cards by a single
`unitKind` via `?kind=` and the client refetches `/api/practice?kind=X` on every change (`Practice.tsx`).
`progress.ts`'s `chapterProgress` already groups chapter→unit with per-user counts in course order — the
model to imitate for the picker's topic list. The deck/shuffle logic (`src/shared/practice-deck.ts`) only
ever sees a card-id array, so it is unaffected by what selects that array. The ticket's "Known" section says
the whole learned set (≤667 cards) is small enough to load once and filter in the browser — this removes the
need to refetch on every selection change entirely.

## Shape chosen
Fetch `/api/practice` once (no params): server returns every learned topic grouped by chapter (id, title,
kind, learned count — chapters/topics with zero learned are absent by construction, via inner joins) plus
every learned card tagged with its `topicId`. The client holds `selectedIds: number[]` and derives the
practice deck's card-id list by filtering `data.cards` to `topicId ∈ selected` — a pure function. Selection
is encoded in `?topics=1,2,5` (comma-separated unit ids), with a `src/shared/practice-topics.ts` module
owning encode/decode, kind-based id lookup (for shortcuts and legacy `?kind=`), and resolution of the
initial selection from: explicit `?topics=`, else legacy `?kind=`, else `localStorage`, else "every learned
topic". An explicit selection that resolves to empty (invalid/unlearned ids, or literally empty) falls back
to "every learned topic" — matching the ticket's literal wording; a live, user-chosen empty selection
("None") is allowed without reloading. This module is the one place later tickets (LJA-15 weak spots,
listening, sentence builder) can reuse for "the cards in play" per their own text.
Considered keeping per-kind server filtering and adding a topic dimension on top: rejected, it still forces
a refetch per change and a second server concept query; the single full-fetch is both simpler and strictly
read-cheaper.

## Removed or simplified
- `practiceKindSchema`/`PracticeKind`/`PRACTICE_KINDS` (`src/shared/cards.ts`) and `parsePracticeKind`/
  `practiceCounts` (`src/server/practice.ts`) — the whole "practice kind" concept is replaced by topics.
- The `kind` query-string plumbing in `handlePractice` (`src/server/http/app.ts`) — one full fetch now, no
  per-change refetch, no server-side kind filter.
- `KindFilter`, `totalLearned` and the two kind-reconciliation effects in `Practice.tsx` — replaced by one
  resolve-on-load call into the shared module; no effect is needed to "snap back" after the fact.

## Files touched
`src/shared/cards.ts`, `src/shared/api.ts`, new `src/shared/practice-topics.ts`, `src/server/practice.ts`,
`src/server/http/app.ts`, `src/client/pages/Practice.tsx`, new `src/client/components/TopicPicker.tsx`,
`test/server/practice.test.ts`, new `test/shared/practice-topics.test.ts`, `tools/verify/flows/practice.mjs`.

## Risks
- The verify flow needs a user with learned cards in two chapters; simulating that through the real daily
  queue would be slow, so the flow seeds `user_cards` directly (same pattern the unit tests already use),
  picked dynamically by chapter/unit `order` rather than hardcoded titles.
- `<details>` nesting: Map.tsx already uses one `<details>` per chapter for progress; the picker here is one
  outer `<details>` (open/closed) with flat chapter sections inside, since nesting disclosures buys nothing
  for a short, always-relevant list and the ticket only asks the whole picker to be collapsible.
