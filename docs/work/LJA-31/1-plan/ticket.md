# The call in Talk works with the real voice service, not only with the stand-in

Version: fix
Preview: /talk
Short name: Call meets the real service
In one sentence: Calls in Talk connect reliably, your partner stops when you talk over it, and running out of credit is said plainly.
Follows: LJA-29

## Goal
The points in which the call differs from what the voice service documents are put right, so that a real call connects, can be interrupted, and says plainly why it ended.

## Done-check (must be able to pass or fail)
On the running app, signed in, with OpenAI replaced by the stand-in:
1. The connection offer that reaches our server, and from there the service, holds at least one network address. The browser waits until it has finished gathering its addresses, and sends the description as it stands then. If gathering takes longer than ten seconds the call ends with the line for a service that cannot be reached, and the microphone is off. A browser check fails if the offer arrives without an address.
2. Each of these error codes, answered with status 429, shows the no-credit line, whatever the error's type says: `insufficient_quota`, `credit_balance_exhausted`, `organization_spend_limit_exceeded`, `project_spend_limit_exceeded`, `api_key_spend_limit_exceeded`, `organization_usage_limit_exceeded`. A 429 for too many requests does not show it.
3. The instructions the stand-in receives have the headings `Backchannel policy:`, `Interruption policy:` and `Delegation policy:`. The second says: stop speaking at once when the learner talks, even in the middle of a sentence; listen until they finish; answer their latest request and do not pick up the old answer again. The third holds the line about never handing work over. Everything the instructions said before is still there.
4. A call the service closes with the reason `content` ends with its own plain line, that the service stopped the call, and not with the line for a lost connection.
5. A message on the event channel that is not JSON is ignored: no uncaught error in the page, and the call goes on.
6. The documentation says that a call ends after 30 minutes, or after 2 minutes in which nobody speaks.
7. `node tools/verify/drive.mjs all` passes.

## Proof wanted
- `npm run gates` output, green.
- Server tests for every code in item 2 and for the plain 429.
- The `talk` browser check, green, with the line that shows the offer held an address.

## Known
- LJA-29's builder could not open the service's pages and worked from its published package. The pages were compared with the finished code by hand on 2026-12-23. Only the first three points of the done-check differ; points 4 to 6 are the reviewer's notes on LJA-29. The request and answer shapes, the event names, the greeting, the reply to a task handed over and storage being off all match, so leave those alone.
- From the service's guide for browsers, as read that day: set the local description, wait for address gathering to complete, then send the local description, not the offer made before it. Their own example gives up after ten seconds.
- From its error page: read the code first, because the type is only sometimes `insufficient_quota`.
- From its prompting guide: keep those three headings and put your own text under them; without a rule the partner may carry on with its old answer at the next pause.
- The voice `harema` is in the service's own voice table as a native, feminine Japanese voice. Keep it.
- Address gathering normally ends within a second on a home network. The page already says it is connecting during that time.
- The pages cannot be opened from inside a build. What is needed from them is written here.

## Limits of this ticket
- Nothing about a call is stored, and no sound or transcript is logged.
- No new dependency, no change to the database, and no change to the `scripts` section of `package.json`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/LJA-31`. Do not push.
