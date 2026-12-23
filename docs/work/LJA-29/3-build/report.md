# LJA-29 report

**No real OpenAI request was made.** Every test and browser flow used a stand-in.

## Changed
`/talk` is now one Call button and a live WebRTC voice call (`gpt-live-1.2`, voice `harema`). `client/call/liveCall.ts` owns the call and
has one `end(reason)`; `server/call.ts` swaps the browser's offer for the service's answer (`POST /api/talk/call`).

## Removed or simplified
Old Talk (topics, typed chat, hold to talk, transcription, reply speech, review, their 6 endpoints, schemas, tests, stand-ins, checks),
`@anthropic-ai/sdk`, four settings, `Shell`'s `fullHeight`, the speech queue, the fake-microphone WAV generator.
`voicevox.ts` moved to `scripts/audio/`. Lines, without `docs/work` and the lock file: **1,788 added, 4,542 removed** (`src`: 561 / 1,872).

## Proof
- `npm run gates`: green, 1,092 tests. Server tests cover good start, no key, no credit, error, signed out, wrong origin.
- `node tools/verify/drive.mjs all`: 18 of 18 flows pass (`.verify-evidence/check-result-4.txt`). Sound measured both ways between two
  browser pages; mute silences it. Pictures: `talk-{before,during,after}-{390x844,1180x820}-{light,dark}.png`.
- The 30-minute and 2-minute limits were proven by moving the page's clock, not by waiting.
- `src`, `test`, `tools`: no match for `anthropic`, `whisper` or `talk/reply`.

## Failures on the way
- No gate failed in my runs.
- Browser: the partner heard nothing from the learner. The test browser fed silence from the WAV file; its built-in fake microphone works.
- Browser: `responsive-talk` failed once. The test skipped the clock while the stand-in still spoke; it now waits for "Listening".

## Not verified
- **OpenAI's six pages could not be read** (WebFetch not granted). Request and event shapes come from the types in `openai@7.82.1`,
  downloaded to the temp folder, not installed. So I could not check where the pages differ from the ticket.
- `harema` is not among that package's named voices (`shida` is; the type accepts any text). If the service refuses it, Call says the
  service may be down and the server log shows the status and error code. The first real call is the test.
- Real speech, echo cancellation on a speaker, the partner greeting first, and the real shape of "no credit".
- iPhone and iPad Safari: tap-to-start sound, wake lock, microphone mark.
- Hang up before the connection opens, or closing the tab, may not deliver `session.close`; the service should then drop the call.
- No picture of the old Talk page: the check only runs the current tree.

## For the documentation writer
- Talk is a voice call. New settings: `OPENAI_API_KEY` ($0.05 a minute), optional `OPENAI_BASE_URL` (tests only).
- Gone: `ANTHROPIC_API_KEY`, `CLAUDE_MODEL`, `TALK_DAILY_TURNS`, `WHISPER_URL`, `ANTHROPIC_BASE_URL`. VOICEVOX is for `npm run audio` only.
- A call ends after 30 minutes, or 2 minutes of silence. Nothing about a call is stored.
- `npm run docs` fails until `docs/reference/configuration.md` drops `server/talk.ts`, `whisper.ts` and `voicevox.ts`;
  `docs/architecture.md` still describes the old services.
