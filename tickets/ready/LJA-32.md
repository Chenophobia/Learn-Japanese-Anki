# A slow network never holds up the start of a call

Version: fix
Preview: /talk
Short name: Calls start without a long wait
In one sentence: A call in Talk starts within a couple of seconds of waiting, also when one of your network connections is slow to answer.
Depends on: LJA-31

## Goal
LJA-31 waits up to ten seconds for the browser to gather its network addresses and then gives the call up. One slow connection, such as a VPN, must not cost the user that wait or the call: after a short wait the call goes ahead with the addresses that are there.

## Done-check (must be able to pass or fail)
On the running app, signed in, with OpenAI replaced by the stand-in:
1. When gathering is complete, the offer leaves at once, as today.
2. When gathering is not complete after 2 seconds, the current local description is sent as it stands then, and the call connects. A browser check holds gathering open and sees the call reach "Speaking".
3. When there is no address at all after 2 seconds, nothing is sent. The page keeps waiting for the first address and sends as soon as there is one. After ten seconds without any, the call ends with the line for a call that could not connect, and the microphone is off.
4. The stand-in used by the browser checks refuses an offer that holds no `a=candidate` line, with an error status, so a call without addresses can never pass a check again. One check sends it such an offer and sees it refused.
5. Hanging up during the wait ends the call at once, and no offer leaves afterwards.
6. `node tools/verify/drive.mjs all` passes.

## Proof wanted
- `npm run gates` output, green.
- The `talk` browser check, green, with the lines for items 2 to 5.

## Known
- The first version of the call sent its offer before any address was known. On a clean Linux machine that failed every time: the page stayed at "Connecting…" and then said the call could not connect. With the addresses in the offer the same check passed.
- The browser check from LJA-31 that expects ten seconds of waiting whatever is known has to change with this.
- No address server is configured, so gathering usually ends in well under a second.

## Limits of this ticket
- Nothing else about the call changes.
- No new dependency, no change to the database, and no change to the `scripts` section of `package.json`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/LJA-32`. Do not push.
