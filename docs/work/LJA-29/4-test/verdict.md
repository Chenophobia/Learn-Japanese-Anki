**Goal:** an independent verdict on LJA-29, which makes Talk a live voice call. I found nothing that breaks the change. The findings are small notes.

## What I ran

- **Gates:** `sh scripts/gates.sh` exits 0 with 1,092 tests passing. `npm run docs` is ok for 11 pages.
- **Browser drive:** Chrome can't start in my sandbox, so I read the orchestrator's run. It shows 18 of 18 flows passing. It was made after the merge with `main`, and only Markdown has changed since. I also read both Talk flows and looked at five screenshots.
- **The shipped server on port 7674:** I used the real seed, marked all 667 cards as studied, and set some of the old Talk settings to junk.
  - The stand-in received `gpt-live-1.2`, `harema`, `store: false`, every rule in done-check 4, and the studied words (4,663 bytes).
  - A service that hangs gives "unavailable" after 15 seconds.
  - Calls added no rows to the user, card or review tables.
- **Call endpoint, 23 requests:**
  - Bad service replies included an empty body, 403, rate limit, refused voice, wrong shapes and errors repeating the key.
  - Bad requests covered signed out, a fake cookie, other origins, broken JSON and a 70 kB offer.
  - The key never appeared in a reply or in the server log, and no refused request reached the service.
  - The old Talk POST endpoints answer 404.
- **Call controller, 23 fault cases with a fake browser:** all held. They included:
  - pressing Call twice at once
  - the microphone being granted after hanging up
  - a late answer
  - a service that never confirms the close
  - short and long network drops
  - credit running out mid-call

*Prove It Works* shaped this: I drove the real server and the real controller instead of relying on the author's tests.

## Notes (none blocks)

1. **Missing evidence file.** The build report cites `.verify-evidence/check-result-4.txt`, but only `check-result-1.txt` exists. The claim itself holds in the orchestrator's run.
2. **Misleading line when no microphone is plugged in.** The page says "The microphone is blocked. Allow it for this site", because every microphone error ends as `mic-refused` (`src/client/call/liveCall.ts:231`).
3. **Old Talk entries in the changelog.** Under Unreleased, LJA-19 to LJA-22, LJA-25 and LJA-27 still describe the chat, its text box and its review. The new top line says the typed chat and review are gone.
4. **Repeated test helpers.** `signIn` and `ensureTheme` in `tools/verify/lib/call.mjs` closely match copies in other flows. The two Talk flows now share one copy instead of each having its own, so there are fewer than before.

The only escape hatch I found in the added code is one `satisfies CallAnswer`, which is sound.

## What I could not check

- **Real OpenAI behaviour.** Nobody has made a real call. The author couldn't read OpenAI's pages, so the request shape comes from the `openai` package's types, and `harema` is not among its named voices. The first real call is the test.
- **Sound, layout and the recording mark in a browser.** I have these only from the orchestrator's run and its pictures.
- **iPhone and iPad Safari, and echo on a real speaker.**
- **`npm run audio` against a real VOICEVOX engine.** Its 30 related tests pass.

## Processes and ports

- Everything I started has stopped, and the working tree is clean.
- **Leftover server on 7670:** PID 32066, a smoke-test server from the LJA-16 checkout, holds this ticket's port. I left it running. Before I noticed, it received one failed sign-in and one 404 request from me.
- **Ports outside the range:** my endpoint probe used the test helpers' random ports, not 7670 to 7679. It's closed.
- **Refused commands:** some shell commands and two temp-file writes were refused, so I ran the probes inline.

## Checklist

CHECK done-check 1: PASS - The orchestrator's browser run found exactly one Call button and no fields, and the page code and pictures agree.
CHECK done-check 2: PASS - The browser run shows one press connecting, the partner speaking first and a second turn with no press, and my run confirmed the microphone is asked for inside the press.
CHECK done-check 3: PASS - The browser run measured sound both ways and silence on Mute, and my run confirmed echo cancellation is asked for and an early Mute holds.
CHECK done-check 4: PASS - My stand-in received the right model, voice, every listed rule and the studied words from the shipped server, and a test proves the cut at 16,384 bytes.
CHECK done-check 5: PASS - The browser run hung up in 15 ms and also ended the call on leaving, reloading and signing out, and my run stayed under two seconds when the service never confirmed.
CHECK done-check 6: PASS - The 30-minute limit, the 2-minute silence limit and a lost connection each ended the call with their own line in the browser run, using a moved clock, and nothing called again.
CHECK done-check 7: PASS - All four failures showed their own line with the microphone off in the browser run, and my fault cases ended the same way.
CHECK done-check 8: PASS - My requests got 401 signed out, 403 from other origins and no-store on every call reply, with the key in no reply, page, built file or log.
CHECK done-check 9: PASS - The browser run saw the screen lock asked for and no card sound playing, and my run saw the lock taken again when the tab returns and released at the end.
CHECK done-check 10: PASS - The browser run measured all six sizes in both themes before, during and after a call, and the pictures I opened agree.
CHECK done-check 11: PASS - A search of src, test and tools finds none of the three banned words, the old endpoints and package are gone, and the card recording tests pass.
CHECK done-check 12: PASS - The orchestrator's run of the full drive on the merged code passed 18 of 18 flows and exited 0.
CHECK typing: PASS - The added code has no any, non-null assertion, type assertion or ts-ignore, only one sound satisfies.
CHECK comments: PASS - The no-comments gate passes and a search of the added TypeScript and JavaScript lines finds none.
CHECK subtract: PASS - The old chat, six endpoints, speech queue, stand-ins, full-height layout and Anthropic package went, with 4,561 lines removed against 1,812 added.
CHECK lean: PASS - Nothing I found is left dead, and the repeated sign-in and theme test helpers are fewer than before.
CHECK notes: PASS - The design note and build report match the code and are open about what is unproven, apart from one wrong evidence file name.
CHECK docs: PASS - The settings, runbook, architecture and rationale pages match the code, and the changelog's top line says the typed chat and review are gone.

VERDICT: PASS+NOTES
