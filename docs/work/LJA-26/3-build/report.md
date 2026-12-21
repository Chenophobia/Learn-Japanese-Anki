# LJA-26 build report

## What changed and why
Enlarged every control the ticket's "Known" section measured as under 44x44: `AutoPlayToggle`
(32→44), `ModeSwitch` buttons (~32→44 tall), `TopicPicker`'s shortcut pills (~26→44 tall) and its
chapter/topic checkbox rows (~20→44 tall, the whole row stays the touch area via the existing
`<label>` wrap), `WeakSpotsToggle` (same label fix), and Map's "Start studying" link (~36→44
tall). `Header`'s five nav links now sit in their own `justify-between` row (wrapped in `sm:contents`
so it disappears above 640px, leaving the desktop layout in `requirement 6`'s "today" untouched) —
see `docs/work/LJA-26/2-design/design.md` for why a flat `gap-2` couldn't make the four gaps even.
`Practice.tsx`'s summary row switched `items-baseline` to `items-center` since the now-taller
`AutoPlayToggle` no longer reads correctly against a text baseline.

## Removed or simplified
Nothing removed; see design.md's "Removed or simplified" section — this ticket only resizes
existing controls and swaps one spacing mechanism for another.

## How I proved it
- `npm run gates` is green (typecheck, biome, no-comments, unknown-JSON gate, knip, jscpd, all
  1128 unit tests).
- Wrote `tools/verify/flows/responsive-touch.mjs`, registered automatically by `drive.mjs`'s
  directory scan. It seeds a user with kana and vocab cards studied, then: scans every button,
  link, checkbox-label and toggle on `/` (chapter open), `/study` (front and back), `/practice`
  (Cards/Listening/Sentences, picker open) and `/stats`, at 320x568/390x844/820x1180, touch on,
  both themes, asserting each is ≥44x44 and that its centre plus four 20px-inset points all
  resolve (via `elementFromPoint`) back to that same control; checks the header's five-link gaps
  at 320/360/375/390/430px for ≥8px and ≤4px pairwise variance, 44x44 on every header item, and
  one visual line; checks the topic picker and page both fit without horizontal scroll at
  320/375/390px and that truncated names don't wrap; checks `/talk`'s automatic-sound toggle and
  speaker button directly; and checks that 1180x820 with touch off keeps today's nav order and
  layout. It also ran a standalone smoke test of the seeding logic against a freshly-seeded
  database (outside Chrome) to confirm it learns real kana + vocab units without error.
- Could not run this flow end to end myself: this sandbox cannot start headless Chrome (by
  design, per the task brief). I did confirm `node tools/verify/drive.mjs responsive-touch` gets
  through building the client, seeding the verify user, and starting the server before failing
  only at the Chrome-launch step — so everything short of the browser run is exercised.

## Gate failures and how I resolved them
`biome ci .` initially flagged formatting in the new flow file (long lines, quote style); fixed
with `biome check --write` on that one file, then reran `biome ci .` clean. No other gate failed.

## What I could not verify
The orchestrator's real run (`.verify-evidence/orchestrator-check.txt`) is the first real-browser
check of this ticket. Two risks flagged in the design doc that only a real Chrome run can settle:
1. At exactly 320px, the header's four link gaps may land under the 8px target (math in
   design.md bounds the shortfall at a few pixels at most, using the fact that today's layout,
   with zero gap, already fits 320px). `justify-between` guarantees they're as large as possible
   and perfectly even regardless.
2. Whether the Listening and Sentences practice modes show real content (not an empty state) for
   the seeded kana/vocab cards depends on the checked-in audio manifest and sentence lengths; I
   confirmed the kana glyphs and the chosen vocab unit's sentences look right by reading the seed
   data and manifest, not by rendering them.

## Playbook
Followed the **Bug fix** playbook (poteto-mode), since this ticket's `Version: fix` makes it a
correction to LJA-23's layout rather than new product surface.
