# Talk tab: speak to the partner

Depends on: LJA-19

## Goal
The user can hold a button, say a line in Japanese and have it sent to the partner as text, so a talk needs no typing.

## Done-check (must be able to pass or fail)
On the running app, signed in, with Claude and the Whisper server replaced by stand-in servers and the browser given a recorded clip as its microphone:
1. `/talk` shows a microphone button beside the text box. Holding it (mouse, touch, or the Space key when the text box is not focused) records; letting go sends the clip. While recording, the button shows that it is live and how many seconds have passed.
2. The server passes the clip to the Whisper server at `WHISPER_URL`, asking for Japanese, and returns the text with surrounding white space trimmed. That text is added to the talk as the user's line and sent to the partner exactly as a typed line would be, counting toward the same daily limit.
3. While the clip is being turned into text the page shows a short "listening" state, and the microphone and Send are disabled until the partner's reply has finished or been stopped.
4. A clip shorter than 0.4 seconds is thrown away in the browser with no request. A clip that comes back as empty text adds nothing to the talk and shows "I didn't catch that".
5. Recording stops by itself at 30 seconds and sends what it has. The server refuses a clip over 2 MB with 413.
6. Pressing the microphone stops any speech that is playing (LJA-20, when present) before recording starts.
7. If the user refuses microphone permission, or the browser has no microphone or no recorder, the page says so in one line and typing still works. The page asks for permission only when the button is first pressed, not on load.
8. With `WHISPER_URL` unset the microphone button is not shown and the endpoint answers 404.
9. If the Whisper server is unreachable or answers with an error, the page shows a one-line message, nothing is added to the talk, and typing still works.
10. Signed out, the endpoint answers 401. It follows the same origin rule as the app's other writing requests. The clip is never written to disk or to the database.

## Proof wanted
- `npm run gates` output, green.
- Tests for the endpoint against a stand-in Whisper server started inside the test: steps 2, 5, 8, 9 and 10, including that the request asks for Japanese.
- An addition to `tools/verify/flows/talk.mjs`, passing in `node tools/verify/drive.mjs all`: Chrome is started with a fake microphone fed from a short audio file, the button is held and released, the stand-in's text appears as the user's line and the partner replies. A second run with permission refused shows step 7. Screenshots of the live button, the listening state and the refused state.
- The report says that no real Whisper server was called and no real speech was recognised.

## Known
- The Whisper server is whisper.cpp's `whisper-server` (1.9.6 on the Mac mini). It takes `POST /inference` as a multipart form with the audio in `file`, plus `language=ja` and `response_format=json`, and answers with JSON `{"text": "…"}`; the text ends with a line break. Checked against the installed server on 2026-12-20: a 3.5 second WebM/Opus clip came back correct in about 1 second.
- It runs with its `--convert` option, so it accepts whatever the browser records (WebM/Opus in Chrome, MP4/AAC in Safari). Pass the clip on untouched with its content type.
- Whisper can return a stock phrase for silence or noise. Steps 4 and 5 are the guard; do not add a word filter.
- Headless Chrome accepts `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream` and `--use-file-for-fake-audio-capture=<wav file>`. The verify harness starts one Chrome for all flows; flags added there apply to every flow. A permission can be refused for one page through the DevTools protocol (`Browser.setPermission`).
- The microphone works only on https or localhost. The live site is https.
- On the live machine the Whisper server runs outside the app's container, so its address is always read from `WHISPER_URL`.
- Found by hand on 2026-12-21, outside the sandbox: with `--use-fake-ui-for-media-stream` Chrome grants the microphone even after `Browser.setPermission` has set it to denied for the page, so the refused case can never appear and step 7 fails. Without that flag `Browser.setPermission` works both ways: granted lets the fake device record with no prompt, denied makes getUserMedia fail with NotAllowedError. Drop that one flag from the verify browser and set the microphone permission per page in the flows; keep `--use-fake-device-for-media-stream` and the fake audio file. Change only the verify code for this, not the app.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Do not touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
