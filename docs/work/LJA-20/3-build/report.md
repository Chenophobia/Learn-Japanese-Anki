# LJA-20 build report: Talk tab speaks its replies (client half)

## Scope
Client half only. The server + shared-schema half landed in commit f83fb02 and was left
untouched. This change is src/client/** plus the verify flow and its stand-ins.

## What changed
- src/client/audio/player.ts: play(url, onEnded?) now takes an optional end callback. It sets
  el.onended = onEnded ?? null before play(), so a play() without a callback clears any stale one.
  useCardAudio still calls play(url) and is unaffected.
- src/client/audio/talkSpeech.ts (new): createSpeechQueue({ onSpeaking, onUnavailable }) returns
  { enqueue, stopAll }. A FIFO drains serially: fetch /api/talk/speech, on non-200 or a non-abort
  throw call onUnavailable() and skip (no retry), else play the WAV blob and await its onended
  before the next item. stopAll() clears pending, aborts the in-flight fetch, pause()s, resolves
  and revokes the current playback promise, and sets onSpeaking(null). Because playback advances
  only on onended (pause fires no event), stopAll resolves the pending playback promise itself so
  the drain loop cannot hang after a stop.
- src/client/pages/Talk.tsx: wired the queue in.

## Shape landed on
- Marking: one SentenceSpans component renders each sentence as a <span data-testid=talk-sentence>,
  a plain space text node between spans (outside them so the gap is never highlighted), then an
  optional unmarked trailing rest. The playing sentence's span gets data-speaking=true +
  bg-accent/20 rounded px-0.5; speakingIndex: number | null selects it. Keys are precomputed into a
  data array so the array index is never a JSX key (avoids Biome noArrayIndexKey).
- TurnBubble split: CommittedBubble({ speaker, text, speakingIndex }) re-splits committed partner
  turns with splitCompleteText (user turns render raw text); StreamingBubble({ sentences, rest,
  speakingIndex }) renders the live reply from the splitter's completed output plus peek(). Prop is
  speaker, not role, to dodge Biome useValidAriaRole.
- Id-before-commit: partner turn id allocated at runStream start (streamingPartnerIdRef), and
  finish()'s commit pushes that id directly, so speaking.turnId keeps matching the same bubble
  through the streaming->committed swap and indices line up.
- Enqueue timing: pushDelta feeds each delta to a per-stream createSentenceSplitter() (ref,
  recreated per stream); each completed sentence is displayed and, when speechEnabled && soundOn,
  enqueued with a monotonic index (incremented for every sentence regardless of sound, so it
  matches committed span indices). The commit branch flushes+enqueues the trailing fragment; stop()
  does not. stop/newTalk/top-of-send/unmount all call stopAll(); a useEffect on soundOn calls
  stopAll() when it flips false; voiceUnavailable resets each runStream.

## data-testid added
- talk-sentence on each sentence span (partner only, committed + streaming).
- data-speaking=true only on the span of the sentence now playing.
- talk-voice-unavailable on the quiet unavailable line.
Reused shared selectors otherwise: AutoPlayToggle (button[aria-label^=Automatic sound]),
PlaySoundButton (button[aria-label=Play sound]), VoiceCredit (matched by Voice: VOICEVOX text).
All existing talk testids unchanged; talk-turn still on the bubble div.

## Verify flow (NOT RUN HERE)
- tools/verify/lib/stand-in-voicevox.mjs (new): /speakers (name Verify Voice, style 16),
  /audio_query (echoes text into the recorded request), /synthesis (a real minimal valid silent
  16-bit PCM WAV so Chrome can decode it and fire ended -- the LJA-17 trap). Records method, path,
  text, at.
- tools/verify/lib/stand-in-claude.mjs: REPLY_CHUNKS now a three-sentence reply over five deltas;
  added finishedAt() (set when the last chunk is written). CHUNK_DELAY_MS already 250.
- tools/verify/flows/talk.mjs: happy path passes VOICEVOX_URL/VOICEVOX_SPEAKER=16; asserts order
  while streaming + first /synthesis before stream end, marks+screenshots the speaking span, replay
  button re-speaks in order, sound-off means zero /synthesis + no replay button, Stop mid-stream
  keeps /synthesis count flat after. New assertSpeechDisabled tab (ANTHROPIC set, VOICEVOX unset =>
  talk works, zero sound controls); assertNotSetUp also checks no toggle/credit.

## Proof
- npm run gates green: typecheck, lint+format, no-comments, external-data, knip, full 1112-test
  suite all pass.
- npm run build (Vite) compiles the client cleanly.
- test/client/components/card-slides.test.ts re-run alone after the player.ts change: 8/8 pass.

## Could NOT verify
- Could not run node tools/verify/drive.mjs all (sandbox cannot launch headless Chrome). The flow
  is written to the testids added and existing patterns but has not been exercised; the orchestrator
  must run it outside the sandbox.
- No real VOICEVOX engine was called and no audio was played out loud.
- Highest-risk untested points: (1) headless Chrome actually decoding the silent WAV and firing
  ended so the queue advances to sentences 2/3 -- if it stalls, the order assertion and the replay
  assertion time out; starter/Send clicks are the gesture and the WAV is valid RIFF/WAVE PCM, so it
  should hold. (2) The Stop-timing assertion assumes Stop lands after the 1st and before the 3rd
  /synthesis; the 250ms chunk delay gives wide margin but it is timing-based.

## For the docs writer
/talk now has a sound on/off button (shared Study/Practice toggle + same remembered preference),
the Voice: VOICEVOX -- <name> credit while a voice is in use, a speaker button beside each partner
line to replay it, and sentence-by-sentence speech as the reply streams with the current sentence
highlighted. All of this appears only when the server has VOICEVOX_URL set; unset means /talk
behaves exactly as in LJA-19.
