# LJA-19: Talk tab — build report

## What changed and why
- `src/server/talk.ts`: `knownWords` (reuses `parseCardFaces`, vocab/grammar only), env reads for
  enabled/model/daily cap, `streamTalkReply` — an async generator over `@anthropic-ai/sdk`'s
  `messages.stream`, low effort, text-delta-only, refusal/max_tokens mapped to an `error` event.
- `src/server/http/app.ts`: `GET /api/talk/config`, `POST /api/talk/{start,reply}`, one
  `respondWithTalkStream` NDJSON helper and one `requireTalkUser` guard shared by both routes.
- `src/client/pages/Talk.tsx` (new) + `Header.tsx`/`App.tsx`: starters, streaming view, Stop
  (keeps the partial reply), Retry (discards it, resends), New talk, not-set-up state. Built by a
  delegated subagent per the Feature playbook; I reviewed the diff and fixed one race in my own
  verify flow it exposed.
- `tools/verify/flows/talk.mjs` + `tools/verify/lib/stand-in-claude.mjs`; `harness.mjs` gained an
  `extraEnv` param so this flow runs its own server pointed at the stand-in.
- `test/support/stand-in-claude.ts`: a second, separate stand-in for the test suite — a plain-JS
  one can't be imported from `.ts` without the strip-types flag the verify runner doesn't set.

## Removed or simplified
`talkTopicIdSchema`/`talkRoleSchema`/`talkTurnSchema`/`talkModel` were exported but only used
inside their own file; knip flagged them, now unexported. Factored the duplicated
origin/auth/enabled guard out of the two talk handlers into `requireTalkUser` (jscpd flagged it).
Biome also caught a pre-existing type-only import in `shared/talk.ts`, fixed to `import type`.

## Proof
`npm run gates` green. `test/server/talk.test.ts` and `test/server/http/talk.test.ts` cover
`knownWords` isolation, the daily cap, and all three endpoints against a stand-in Claude server:
instructions/topic/known-words/history in the request, model default + `CLAUDE_MODEL` override,
400 over 60 lines/500 chars with no Claude call, 429 past the cap, `error`-never-`done` on
refusal/max_tokens/upstream failure. 1090 tests pass. Also ran the real spawned `main.ts` server
(not the in-process `handle()` unit tests use) through login → config → start against the
verify-flow's stand-in, confirming the NDJSON body end to end. No real Claude request made anywhere.

## Not verified here
Headless Chrome can't start in this sandbox, so `talk.mjs` (starters, partner-first, two streamed
replies, Stop, New talk, not-set-up, 320px header fit, screenshots) is written but not executed —
the orchestrator's post-run check is the first real browser pass; the 320px header fit is a CSS
judgment call for the same reason.

Playbook: Feature.

## Bug fix (orchestrator rejection)
The real browser run failed `talk.mjs` at "send re-enabled once the opening line finished
streaming": `waitForSendEnabled` waited for the Send button's `disabled` to go `false`, but
`Talk.tsx` disables Send whenever the input is empty (`atLimit || input.trim().length === 0`),
which it always is right after opening a talk or right after `send()` clears it — so that
condition can never become true there, at any of its three call sites, app bug none. Root cause
was in the verify flow, not the app: it was testing the wrong signal for "streaming finished".
Replaced it with `waitForStreamingDone`, which waits for the Stop button to disappear instead
(the actual `isStreaming` signal), at all three sites. `npm run gates` still green, 1090 tests
pass; headless Chrome still can't run here, so this fix itself is unexecuted until the next
orchestrator pass. Playbook: Bug fix.

## Bug fix 2 (orchestrator rejection)
Second real run got through the whole talk conversation (starters, streaming, Stop, New talk) and
then failed in `assertNotSetUp`'s `signIn`: `TypeError: Illegal invocation` inside the
`setReactValue` IIFE, which is what `setter.call(el, ...)` throws when `el` is `null`. Root cause:
`signIn` navigated to a freshly spawned server on a brand-new port (a different origin from the
shared app server every other flow reuses) and immediately queried `input[name="username"]`
without waiting for it to exist — a race against React mounting the Login page on that first,
cross-origin navigation, which the existing shared-origin flows (e.g. `auth.mjs`, copied from)
never hit because they never navigate to a fresh origin mid-flow. Fix: added a `waitFor` on
`!!document.querySelector('input[name="username"]')` right after navigating, before touching the
form. `npm run gates` still green, 1090 tests pass; unexecuted here for the same sandbox reason.

## Bug fix 3 (orchestrator rejection)
Third run failed the same `waitFor` again, but now the form never rendered inside the whole
5000ms window — not a flaky race, a consistent failure. That pointed at the premise, not the
timing: `assertNotSetUp` reused the *same browser tab* `assertTalkFlow` had just navigated through
three different pages of a now-torn-down dedicated server on, then navigated it straight to yet
another dedicated server on a different port. No other flow does this (they all stay on one
already-warm, shared-origin server for their whole run), and reusing one tab across two
independently spun-up origins back to back is exactly the kind of thing a real browser's
site-isolation/connection-pool handling can wedge on. Fix: gave `assertNotSetUp` its own isolated
CDP tab via `openIsolatedTab`/`CdpSession`, the same mechanism `drive.mjs` already uses to isolate
every flow from every other — proven across three full runs with zero flakiness there. `npm run
gates` still green, 1090 tests pass; unexecuted here for the same sandbox reason.
