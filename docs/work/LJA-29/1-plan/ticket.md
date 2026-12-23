# Talk is a live voice call with a Japanese partner

Version: major
Preview: /talk
Short name: Live call in Talk
In one sentence: Talk is now a real voice call: press Call and speak, and your partner answers out loud in Japanese, with help in English when you get stuck.

## Goal
The user presses Call once and then just talks: the partner greets them in Japanese, listens all the time, answers out loud by itself at a natural speed, can be interrupted, and explains in English when they don't understand. This replaces today's Talk completely.

## Done-check (must be able to pass or fail)
On the running app, signed in, with OpenAI replaced by a stand-in:
1. `/talk` shows one Call button and nothing to choose or type: no topics, no text box, no hold to talk, no chat bubbles, no review.
2. One press of Call asks for the microphone, connects, and shows the call: whether it is connecting, listening or speaking, the minutes and seconds so far, Mute and Hang up. The partner speaks first. From then on no press is needed for any turn.
3. The partner's sound plays through the page, and the microphone stays open while the partner speaks, with echo cancellation asked for, so the user can talk over it. Mute stops the user's sound from being sent, and unmute sends it again.
4. The session the server asks for uses model `gpt-live-1.2` and the voice `harema`, and its instructions say: speak polite, everyday Japanese at JLPT N4 level; speak at a normal, lively conversation speed and not slowly, unless asked to slow down; keep turns short; when the learner speaks English, says they don't understand, or seems stuck, explain briefly in English and then go back to Japanese; correct mistakes by saying the line back correctly; never hand work to a backend. They also carry the words the learner has studied, cut to fit the service's limit. A test reads these from the request the stand-in received.
5. Hang up ends the call within two seconds, tells the service the session is closed, and turns the microphone off (the browser's recording mark is gone). Leaving the page or signing out does the same. After hanging up the page is back at the Call button and says how long the call was.
6. A call ends by itself after 30 minutes, and after 2 minutes in which neither side said anything, with one line saying why. A lost connection says so and offers Call again. It never calls again by itself.
7. A refused microphone, no key on the server, no credit left, and the service being down each show their own plain line, and the microphone is off afterwards.
8. The key never reaches the browser: no response body, script or page holds it. Signed out, the call endpoint answers 401. It follows the same origin rule as the app's other writing requests, and its responses are `Cache-Control: no-store`.
9. While a call is on, the screen is kept awake where the browser allows it, and no card sound plays.
10. The page fits, with every control at least 44 by 44 px and none overlapping, at 320x568, 375x667, 390x844, 844x390, 820x1180 and 1180x820, in the light and the dark theme.
11. Everything only the old Talk used is gone: topics, typed chat, hold to talk, transcription, speech made while talking, the end-of-talk review, their endpoints, schemas, tests, stand-ins, browser checks, settings and the Anthropic package. A search of `src/`, `test/` and `tools/` for `anthropic`, `whisper` and `talk/reply` finds nothing. `npm run audio` and the card recordings work as before.
12. `node tools/verify/drive.mjs all` passes.

## Proof wanted
- `npm run gates` output, green.
- Server tests against a stand-in started inside the test: a good start, no key, no credit, an error, signed out, wrong origin.
- `talk` and `responsive-talk` browser flows rewritten for the call and passing in `node tools/verify/drive.mjs all`, with a stand-in that really answers the connection so that sound flows both ways.
- Screenshots of the page before, during and after a call at 390x844 and 1180x820, both themes.
- The report says that no real OpenAI request was made, and how many lines were removed and added.

## Known
- The owner tried today's Talk and rejected it. They want a call like the one they have with a voice assistant, not a chat with buttons. Running cost is accepted. Today's voice speaks far too slowly for them.
- Service chosen on 2026-12-23: OpenAI GPT-Live. It listens and speaks at the same time, runs over WebRTC from the browser, has two native Japanese voices (`harema` feminine, `shida` masculine), and costs $0.05 a minute. Google's Gemini Live is cheaper but takes turns, and its version that listens while speaking is tuned for English.
- Read the current pages before designing, because this service changes often: https://developers.openai.com/api/docs/guides/live.md, https://developers.openai.com/api/docs/guides/live-conversations.md, https://developers.openai.com/api/docs/guides/voice-webrtc.md?api=live, https://developers.openai.com/api/docs/guides/live-prompting.md, https://developers.openai.com/api/docs/guides/live-delegation.md?delegation-mode=client, https://developers.openai.com/api/reference/resources/live/methods/create.md. Where they differ from this ticket, they win; say so in the report.
- As read on 2026-12-23: the browser makes the offer and sends it to our server; our server posts it with the session settings to `POST /v1/live/sessions` using the key and passes the answer back. The browser waits for `session.started` on the data channel `oai-events`. A `developer` message in `session.input` makes the partner greet first. There is no speed setting: speed is asked for in the instructions. `session.close` followed by waiting for `session.closed` ends a session. Transcript events for both sides show when somebody last spoke. Leaving out `delegation` means the model may still hand a task to the app; if it does, the app tells it to answer by itself.
- Also as read on 2026-12-23: instructions hold up to 16,384 tokens and the opening messages up to 8,192. The microphone's track has to stay active while the partner greets, even if nobody speaks yet. The service keeps no recording unless `store` is switched on, so leave it off.
- The server's setting is `OPENAI_API_KEY`, read from the environment. The owner adds it to the live settings. Tests need a way to point the server at a stand-in.
- The settings of the old Talk (`ANTHROPIC_API_KEY`, `CLAUDE_MODEL`, `TALK_DAILY_TURNS`, `WHISPER_URL`) must be ignored without an error if they are still set.
- The tidy-up ticket LJA-28 may be building at the same time. It leaves Talk to this ticket, apart from a made-up user name in the tests and folder paths in old records. Where both change the same Talk lines, this ticket wins. Talk's line in the example settings file, `OPENAI_API_KEY`, belongs to this ticket.
- VOICEVOX still makes the card recordings, and its client and voice credit are still needed there.
- On an iPhone, sound and the microphone may only start from a tap, so everything the call needs must be started by the press of Call.
- The answer for the connection can come from a second page in the test browser, since the server side has no WebRTC of its own.

## Limits of this ticket
- Nothing about a call is stored, and no sound or transcript is logged.
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Do not touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/LJA-29`. Do not push.
