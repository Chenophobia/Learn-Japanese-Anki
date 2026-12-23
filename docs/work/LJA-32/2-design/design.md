# LJA-32 design

## Found
- `connect()` in `src/client/call/liveCall.ts` awaits `iceGatheringState === "complete"` under a 10 s deadline, then sends
  `localDescription`. One slow interface keeps the state at `gathering`, so the call is lost although addresses exist.
- The local description already holds each address when its `icecandidate` event fires.
- The stand-in accepts an offer with no address. Only one assertion in the talk flow looks for one.

## Shapes considered
1. Lower the deadline to 2 s and send whatever is there. It can send an offer with no address, which fails item 3.
2. Poll the description from the 250 ms `tick`. It needs a new phase and puts the send inside the timer.
3. One promise that resolves with the offer to send. Chosen.

## Chosen
One rule: send when the description holds `a=candidate:` and either gathering is complete or 2 s have passed.
It is checked on `icegatheringstatechange`, on `icecandidate` and once after 2 s. It covers items 1 to 3.
The existing 10 s deadline stays and now means "no address at all". `end()` and the `isOver()` check cover item 5.
The stand-in answers 400 to an offer with no `a=candidate:` line.

## Removed or simplified
- `addressesGathered` and the `?? ""` fallback at the send: the wait now hands over the offer itself.
- The talk flow's own "offer arrived without an address" assertion: the stand-in refuses such an offer for every call.
- The ten-seconds-whatever-is-known browser check, replaced by the checks for items 2, 3 and 5.

## Files
- `src/client/call/liveCall.ts`
- `tools/verify/lib/stand-in-openai.mjs` (refusal), `tools/verify/lib/call.mjs` (probe can hide addresses)
- `tools/verify/flows/talk.mjs`
- `docs/explanation/rationale.md` (its gathering line becomes false)

## Order
Checks first, run `talk` and see it fail. Then the fix, run `talk`, then `all`.

## Risks
- Hidden addresses are simulated by rewriting `localDescription` in the test page. No real VPN is involved.
- An offer sent early lacks the slow interface's address. The service never gets it, which the ticket accepts.
- The 2 s timer is real time, so `skipTime` does not move it. The checks wait for real.
