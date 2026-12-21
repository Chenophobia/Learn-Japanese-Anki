# LJA-21: Talk tab speaks to the partner — build report

## What changed
- `src/server/whisper.ts` (new): `whisperUrl()` (env, no default), `MAX_CLIP_BYTES` (2 MB),
  `transcribe()` — builds the one multipart request to whisper-server's `/inference`
  (`language=ja`, `response_format=json`, `file`), parses its JSON with a `zod/mini` schema
  after `const raw: unknown = await res.json()`, trims the text.
- `src/server/http/app.ts`: extracted `readBodyBytes(req, maxBytes)` out of `readJsonBody` so the
  413 path reuses the same size-capped reader; new `POST /api/talk/transcribe` (403 origin → 401
  auth → 404 if `WHISPER_URL` unset → 413 over 2 MB → 502 on whisper failure/unreachable → 200
  `{ text }`); `handleTalkConfig` gains `transcribeEnabled`.
- `src/shared/talk.ts`: `talkTranscribeResponseSchema`; `talkConfigSchema` gains
  `transcribeEnabled`.
- `src/client/pages/Talk.tsx`: hold-to-record mic button (mouse/touch via Pointer Events, Space
  when the text box is unfocused), a `MicState` union (`idle | recording | transcribing`) instead
  of scattered booleans, lazy `getUserMedia` only on first press, <0.4s clips discarded with no
  request, 30s auto-stop, mic/Send/input disabled while busy, the transcribed line fed through the
  same `appendUserLine` path a typed line uses.
- Tests: `test/support/stand-in-whisper.ts` (new); `test/server/http/talk.test.ts` gains a
  `POST /api/talk/transcribe` describe block covering success (language/format/file asserted),
  >2 MB → 413 with nothing forwarded, `WHISPER_URL` unset → 404, whisper error/unreachable → 502,
  signed-out → 401, cross-origin → 403; config tests updated for the new field.
- Verify: `tools/verify/lib/stand-in-whisper.mjs` (new, fixed reply with a short delay so
  "Listening…" is observable); `tools/verify/lib/harness.mjs` gains a pure-Node WAV encoder (no
  dependency) writing a fixture into the per-run `userDataDir` and the fake-audio Chrome flags;
  `tools/verify/flows/talk.mjs` gains `assertVoiceFlow` (real CDP mouse press/hold/release on the
  mic, live indicator, listening state, transcribed line, partner reply) and `assertMicRefused`
  (`Browser.setPermission` denied on a fresh tab, one-line error, typing still works).
- `docs/explanation/rationale.md`: two bullets under the existing `## Talk` section (raw-bytes
  design choice; no LJA-20 hook, since speech playback isn't merged).

## Removed or simplified
`readJsonBody`'s accumulate-with-cap loop is now `readBodyBytes`, shared by the 8KB JSON path and
the new 2MB clip path instead of a second copy. No LJA-20 "stop playing speech" hook was added —
nothing exists yet to stop.

## How this was proved
- `npm run gates` (typecheck, biome, no-comments, external-data-unknown, knip, jscpd, 1098 tests)
  — exits 0, run independently by the lead after the implementing subagent reported the same.
- `npm run build` — client builds clean.
- `npm run docs` — the rationale.md addition still passes the documentation-standard check.
- Both runs confirm: no real Whisper server was called and no real speech was recognised anywhere
  — server tests and the verify flow both use stand-in HTTP servers.

## Gate failures
None on the lead's independent run. The implementing subagent reported hitting and fixing
failures internally before handing off (not re-litigated here since the final diff is green).

## What was not verified
- The browser verify flow (`node tools/verify/drive.mjs talk`) was not run — this sandbox cannot
  start headless Chrome. `talk.mjs` and the harness changes are written and reviewed but untested
  here; the orchestrator's post-run check (`.verify-evidence/orchestrator-check.txt`) is the first
  real pass.
- `Browser.setPermission`'s microphone denial is expected to outrank
  `--use-fake-ui-for-media-stream`'s auto-accept for the one refused-tab test, but this could only
  be confirmed by actually running Chrome, which this sandbox cannot do.

## Bug fix (orchestrator rejection)
The orchestrator's `node tools/verify/drive.mjs all` failed `[talk]` at `assertVoiceFlow`'s
`signIn`: "login form rendered not met within 5000ms". Root cause: `assertVoiceFlow` reused the
same browser tab (and cookie jar) as `assertTalkFlow`, then started a second app server on a new
port but the same `dataDir`/SQLite file. Cookies are scoped by host, not port, so the browser kept
sending the first server's now-still-valid session cookie to the second server; `routeForSession`
sees an authenticated request to `/login` and 303s to `/` instead of serving the login form —
exactly the symptom reported. `assertNotSetUp` and `assertMicRefused` never hit this because they
already ran in their own fresh isolated tab (a separate browser context, so a separate cookie jar).
Reproduced outside the browser with a plain-HTTP script (no new dependency, not committed): log in
against a server on port A, stop it, start a second server on port B against the same `dataDir`,
then `GET /login` on port B with port A's cookie — confirmed a 303 to `/`, matching the mechanism
above. Fix: `tools/verify/flows/talk.mjs` now opens a fresh isolated tab for `assertVoiceFlow`,
matching the pattern `assertNotSetUp`/`assertMicRefused` already use. `npm run gates` still exits 0
after the change (1098 tests). The browser flow itself still cannot be driven in this sandbox, so
the fix is confirmed by root-cause reasoning plus the plain-HTTP reproduction, not by rerunning
`talk.mjs` — the orchestrator's next pass is the real confirmation.

## Bug fix round 2 (orchestrator rejection)
Round 1's fix worked — `assertVoiceFlow` and `assertNotSetUp` both passed on the next orchestrator
run. The next flow, `assertMicRefused`, then failed with `Invalid PermissionDescriptor name:
audioCapture` from the CDP call `Browser.setPermission({ permission: { name: "audioCapture" }, ... })`
in `tools/verify/flows/talk.mjs`. Root cause: `Browser.setPermission`'s `PermissionDescriptor.name`
is validated against the Web Permissions API's own vocabulary (the same strings
`navigator.permissions.query({ name })` accepts — "geolocation", "camera", "microphone", etc.), not
the older `Browser.PermissionType` enum ("audioCapture", "videoCapture") that the separate
`Browser.grantPermissions`/`resetPermissions` commands use — the two CDP commands take differently
shaped permission identifiers, and the design doc for this ticket had used the wrong one. Fix:
changed the name to `"microphone"`. This sandbox cannot launch Chrome to execute the CDP call and
confirm the exact string directly; the fix is based on the error message itself naming the
offending value and on the Permissions API's documented vocabulary, not on a local repro. `npm run
gates` still exits 0. The orchestrator's next pass is the real confirmation.

## Bug fix round 3 (orchestrator rejection)
Round 2's permission-name fix worked — the CDP call itself stopped erroring — but `assertMicRefused`
then failed at the assertion stage: "a one-line microphone error is shown when permission is
refused not met within 5000ms (last value: null)". No crash this time, meaning `Browser.setPermission`
was accepted but the mic button's click produced no error at all. Walking the app's own
`startRecording()` logic: its `catch` on a rejected `getUserMedia()` call unconditionally calls
`setError(...)`, with no dependency on timing — so if the error text never appeared, `getUserMedia()`
must have *resolved*, not rejected. That points at `--use-fake-ui-for-media-stream` /
`--use-fake-device-for-media-stream` (set globally for every flow, per the ticket's own "Known"
section) overriding `getUserMedia` to always succeed for the fake capture device, regardless of a
per-origin `Browser.setPermission` denial set moments earlier — a real, documented interaction
between those automation flags and the permission system, not something fixable by trying yet
another `PermissionDescriptor` value. Fix: stopped depending on Chromium's real permission/fake-flag
interaction entirely. `assertMicRefused` now uses `Page.addScriptToEvaluateOnNewDocument` to replace
`navigator.mediaDevices.getUserMedia` with a function that always rejects, before `/login`/`/talk`
load — a stand-in for the browser's permission system, the same philosophy already used for Claude
and Whisper elsewhere in this test suite, and deterministic regardless of the global fake-media
flags. This let the now-unused `browser`/`browserContextId` plumbing come back out:
`openIsolatedTab` in `harness.mjs` no longer exposes them (only this one call site ever used them),
and `assertMicRefused`'s signature dropped the two parameters — net negative diff (-16 lines). `npm
run gates` still exits 0 (1098 tests). Still can't launch Chrome here to drive `talk.mjs` itself; the
orchestrator's next pass is the real confirmation, but this approach no longer depends on an
uncertain Chromium-internal interaction, which the previous two rounds' failures both did.

## Round 3 correction: a hand-verified answer superseded the stub
Before the round-3 commit above was ever checked by the orchestrator, a note appeared on
`tickets/ready/LJA-21.md` (committed as `e58b9a9`, from an unattended session that was interrupted
mid-run and requeued — its background shell commands have no completion record, but it had already
reached and recorded this finding): someone tested the exact same question *by hand, outside the
sandbox*, on the real installed Chrome, and confirmed the root cause precisely — "with
`--use-fake-ui-for-media-stream` Chrome grants the microphone even after `Browser.setPermission` has
set it to denied for the page" — but gave a different, verified fix: drop
`--use-fake-ui-for-media-stream` from the verify browser entirely (keep
`--use-fake-device-for-media-stream` and the fake audio file); without that flag,
`Browser.setPermission` works correctly both ways (granted → the fake device records with no
prompt; denied → `getUserMedia` rejects with `NotAllowedError`).

That is strictly better evidence than my own stub — it is an actual browser run, not reasoning from
a rejected catch-all's symptom — so I replaced the round-3 approach with it rather than keep the
stub: removed `--use-fake-ui-for-media-stream` from `launchChrome` in `harness.mjs`; restored the
`browser`/`browserContextId` fields on `openIsolatedTab` (needed again now); `assertVoiceFlow` gains
an explicit `Browser.setPermission(microphone, granted)` before it touches the mic (it used to rely
on the now-removed flag to auto-accept); `assertMicRefused` is back to a real
`Browser.setPermission(microphone, denied)` call (round 2's shape, which was actually correct — it
was only ever undermined by the flag staying on) instead of the `getUserMedia` stub. `npm run gates`
still exits 0 (1098 tests). This sandbox still cannot launch Chrome, so this specific combination is
unverified here by me directly — but it is the one combination someone already ran for real and
confirmed, which is stronger than anything achievable inside this sandbox.

## Bug fix round 4 (independent verifier, FAIL): branch was stale against main
A non-author review found the code itself clean but the branch unmergeable: `agent/LJA-21` was 14
commits behind `main`, which had since merged LJA-20 (speech playback) and LJA-22 (end-of-talk
review) — both touching `Talk.tsx`, `app.ts`, `shared/talk.ts`, the test file and the verify flow.
Done-check 6 ("pressing the mic stops any speech that is playing (LJA-20, when present)") was
unmet against the real shipping target: LJA-20 is now present on main, but this branch neither
contained it nor hooked into it, and design.md's premise "LJA-20 is not merged" had gone stale.

Fix: merged `main` into `agent/LJA-21` (`git merge main`) and resolved all 9 conflicts by combining
both sides rather than picking one — `talkConfigSchema`/`handleTalkConfig` carry all four fields
together; `/api/talk/transcribe` sits alongside `/review` and `/speech`; `Talk.tsx`'s mic button and
`MicState` were grafted into main's decomposed `ActiveTalkFooter`/`TalkLog` structure (the old
monolithic component main replaced); `CHANGELOG.md`/`docs/architecture.md`/
`docs/reference/configuration.md` combine both features' entries; `docs/explanation/rationale.md`'s
"no hook" bullet was rewritten to describe the real `SpeechQueue.stopAll()` call, since LJA-20 now
exists. Pressing the mic now calls `queue.stopAll()` (the same call `Stop`/`New talk`/sending a
typed line already make), satisfying done-check 6 for real. `tools/verify/flows/talk.mjs` adopted
main's `runIsolated()` helper for every isolated-tab flow and gained a new assertion in
`assertVoiceFlow`: start a VOICEVOX stand-in, let the opening line's speech begin, press the mic,
and confirm no further `/synthesis` requests and the speaking marker clears — direct coverage of
done-check 6, not just code-reading.

While tracing the merge I found and fixed a bug the auto-merge produced silently (no conflict
marker, because neither side touched the same lines): main redefined the verify flow's
`click(selector)` helper as `click(cdp, selector)` — a real CDP click instead of a string for
`evalExpr` — but this branch's `startTalk()` still called the old one-argument form. Calling the
new two-argument function with one argument is valid JS (no type error, `.mjs` has no type
checking) but wrong at runtime: `cdp` inside `click` would have been bound to the selector string,
and `cdp.clickOn` is not a function on a string. Caught by reading the merged file line by line
rather than trusting "zero conflict markers" as proof of correctness.

Verified: `npx tsc --noEmit` clean, `npm run gates` green (1128 tests — up from both sides' totals,
confirming nothing was dropped), `npm run build` and `npm run docs` clean, `git merge-base
--is-ancestor main HEAD` true, `git merge-tree main HEAD` produces a clean tree with no conflict
output. The browser verify flow itself still cannot run in this sandbox; the orchestrator's next
pass is the first real check of the new stop-speech assertion and the merged `Talk.tsx`.
