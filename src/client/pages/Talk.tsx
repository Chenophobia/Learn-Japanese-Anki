import { Fragment, type RefObject, useEffect, useRef, useState } from "react";
import {
  createSentenceSplitter,
  type SentenceSplitter,
  splitCompleteText,
  TALK_MAX_LINE_LENGTH,
  TALK_MAX_TURNS,
  TALK_REVIEW_MIN_USER_LINES,
  TALK_TOPICS,
  type TalkReview,
  type TalkTopicId,
  type TalkTurn,
  talkConfigSchema,
  talkReviewSchema,
  talkStreamEventSchema,
  talkTranscribeResponseSchema,
} from "../../shared/talk.ts";
import { createSpeechQueue, type SpeechQueue } from "../audio/talkSpeech.ts";
import { useAutoPlaySound } from "../audio/useAutoPlaySound.ts";
import { AutoPlayToggle } from "../components/AutoPlayToggle.tsx";
import { PlaySoundButton } from "../components/PlaySoundButton.tsx";
import { VoiceCredit } from "../components/VoiceCredit.tsx";
import { useAuthedJson } from "../shell/useAuthedJson.ts";

type ChatTurn = { id: number; role: TalkTurn["role"]; text: string };

type MicState =
  | { kind: "idle" }
  | { kind: "recording"; startedAt: number }
  | { kind: "transcribing" };

const MIN_CLIP_MS = 400;
const MAX_CLIP_MS = 30000;
const MIC_ERROR_MESSAGE = "Couldn't use the microphone. Type instead.";
const NO_SPEECH_MESSAGE = "I didn't catch that.";
const VOICE_ERROR_MESSAGE = "Could not reach the voice service.";

function micLabel(micState: MicState, elapsed: number): string {
  if (micState.kind === "recording") return `Recording ${elapsed}s`;
  if (micState.kind === "transcribing") return "Listening…";
  return "Hold to talk";
}

function activeElementIsTalkInput(): boolean {
  return document.activeElement?.getAttribute("data-testid") === "talk-input";
}

type TalkRequest =
  | { kind: "start"; topic: TalkTopicId }
  | { kind: "reply"; topic: TalkTopicId; history: TalkTurn[]; message: string };

type StreamStart =
  | { kind: "stream"; body: ReadableStream<Uint8Array> }
  | { kind: "redirect" }
  | { kind: "capped" }
  | { kind: "failed" };

const ERROR_MESSAGE = "Something went wrong. Try again.";
const CAP_MESSAGE = "You've reached today's Talk limit. Come back tomorrow.";

function handleLines(
  lines: readonly string[],
  onDelta: (text: string) => void,
): "done" | "error" | null {
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    const raw: unknown = JSON.parse(trimmed);
    const event = talkStreamEventSchema.parse(raw);
    if (event.type === "delta") onDelta(event.text);
    else if (event.type === "done") return "done";
    else return "error";
  }
  return null;
}

async function readNdjson(
  body: ReadableStream<Uint8Array>,
  onDelta: (text: string) => void,
): Promise<"done" | "error" | "incomplete"> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let chunk = await reader.read();
  while (!chunk.done) {
    buffer += decoder.decode(chunk.value, { stream: true });
    const parts = buffer.split("\n");
    buffer = parts.pop() ?? "";
    const outcome = handleLines(parts, onDelta);
    if (outcome !== null) return outcome;
    chunk = await reader.read();
  }
  return handleLines([buffer], onDelta) ?? "incomplete";
}

async function postTalk(req: TalkRequest, signal: AbortSignal): Promise<StreamStart> {
  const target =
    req.kind === "start"
      ? { url: "/api/talk/start", body: { topic: req.topic } }
      : {
          url: "/api/talk/reply",
          body: { topic: req.topic, history: req.history, message: req.message },
        };
  const res = await fetch(target.url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(target.body),
    signal,
  });
  if (res.status === 401) return { kind: "redirect" };
  if (res.status === 429) return { kind: "capped" };
  if (!res.ok || res.body === null) return { kind: "failed" };
  return { kind: "stream", body: res.body };
}

type ReviewStart =
  | { kind: "ok"; review: TalkReview }
  | { kind: "redirect" }
  | { kind: "capped" }
  | { kind: "failed" };

async function postTalkReview(topic: TalkTopicId, history: TalkTurn[]): Promise<ReviewStart> {
  try {
    const res = await fetch("/api/talk/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ topic, history }),
    });
    if (res.status === 401) return { kind: "redirect" };
    if (res.status === 429) return { kind: "capped" };
    if (!res.ok) return { kind: "failed" };
    const raw: unknown = await res.json();
    return { kind: "ok", review: talkReviewSchema.parse(raw) };
  } catch {
    return { kind: "failed" };
  }
}

function applyReviewOutcome(
  outcome: ReviewStart,
  setters: {
    setReview: (review: TalkReview) => void;
    setReviewError: (message: string) => void;
  },
) {
  if (outcome.kind === "redirect") {
    window.location.href = "/login";
    return;
  }
  if (outcome.kind === "capped") setters.setReviewError(CAP_MESSAGE);
  else if (outcome.kind === "failed") setters.setReviewError(ERROR_MESSAGE);
  else setters.setReview(outcome.review);
}

function bubbleClass(role: TalkTurn["role"]): string {
  const base = "rounded-lg border px-3 py-2 text-sm break-words whitespace-pre-wrap";
  return role === "user"
    ? `${base} border-accent/30 bg-accent/15 text-ink`
    : `${base} border-hairline bg-surface text-ink`;
}

function SentenceSpans({
  sentences,
  rest,
  speakingIndex,
}: {
  sentences: readonly string[];
  rest: string;
  speakingIndex: number | null;
}) {
  const parts = sentences.map((text, index) => ({
    key: `sentence-${index}`,
    text,
    lead: index > 0,
    speaking: index === speakingIndex,
  }));
  return (
    <>
      {parts.map((part) => (
        <Fragment key={part.key}>
          {part.lead ? " " : null}
          <span
            data-testid="talk-sentence"
            data-speaking={part.speaking ? "true" : undefined}
            className={part.speaking ? "bg-accent/20 rounded px-0.5" : undefined}
          >
            {part.text}
          </span>
        </Fragment>
      ))}
      {rest.length > 0 ? `${parts.length > 0 ? " " : ""}${rest}` : null}
    </>
  );
}

function CommittedBubble({
  speaker,
  text,
  speakingIndex,
}: {
  speaker: TalkTurn["role"];
  text: string;
  speakingIndex: number | null;
}) {
  return (
    <div data-testid="talk-turn" data-role={speaker} className={bubbleClass(speaker)}>
      {speaker === "user" ? (
        text
      ) : (
        <SentenceSpans sentences={splitCompleteText(text)} rest="" speakingIndex={speakingIndex} />
      )}
    </div>
  );
}

function StreamingBubble({
  sentences,
  rest,
  speakingIndex,
}: {
  sentences: readonly string[];
  rest: string;
  speakingIndex: number | null;
}) {
  return (
    <div data-testid="talk-turn" data-role="partner" className={bubbleClass("partner")}>
      <SentenceSpans sentences={sentences} rest={rest} speakingIndex={speakingIndex} />
    </div>
  );
}

function Starters({ onStart }: { onStart: (id: TalkTopicId) => void }) {
  return (
    <div className="pb-4 sm:pb-6">
      <div className="mb-6">
        <h1 className="text-ink text-2xl font-semibold">Talk</h1>
        <p className="text-ink-muted mt-1 text-sm">
          Pick a topic to start a conversation in Japanese.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TALK_TOPICS.map((topic) => (
          <button
            key={topic.id}
            type="button"
            data-testid="talk-starter"
            data-topic={topic.id}
            onClick={() => onStart(topic.id)}
            className="border-hairline bg-surface text-ink hover:border-accent focus-visible:ring-accent rounded-lg border p-4 text-left text-sm font-medium transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/10"
          >
            {topic.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function TalkLog({
  turns,
  isStreaming,
  speaking,
  speechOn,
  displaySentences,
  partialRest,
  streamingSpeakingIndex,
  onReplay,
  logRef,
}: {
  turns: readonly ChatTurn[];
  isStreaming: boolean;
  speaking: { turnId: number; index: number } | null;
  speechOn: boolean;
  displaySentences: readonly string[];
  partialRest: string;
  streamingSpeakingIndex: number | null;
  onReplay: (turn: ChatTurn) => void;
  logRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      ref={logRef}
      data-testid="talk-log"
      aria-live="polite"
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto"
    >
      {turns.map((turn) =>
        turn.role === "user" ? (
          <div key={turn.id} className="flex max-w-[85%] self-end">
            <CommittedBubble speaker="user" text={turn.text} speakingIndex={null} />
          </div>
        ) : (
          <div key={turn.id} className="flex max-w-[85%] items-start gap-1 self-start">
            <CommittedBubble
              speaker="partner"
              text={turn.text}
              speakingIndex={speaking?.turnId === turn.id ? speaking.index : null}
            />
            {speechOn && <PlaySoundButton size="sm" onPlay={() => onReplay(turn)} />}
          </div>
        ),
      )}
      {isStreaming && (
        <div key="streaming" className="flex max-w-[85%] self-start">
          <StreamingBubble
            sentences={displaySentences}
            rest={partialRest}
            speakingIndex={streamingSpeakingIndex}
          />
        </div>
      )}
    </div>
  );
}

function ActiveTalkFooter({
  voiceUnavailable,
  error,
  pending,
  onRetry,
  input,
  onInputChange,
  onSubmit,
  isStreaming,
  onStop,
  atLimit,
  speechEnabled,
  voice,
  transcribeEnabled,
  micState,
  micText,
  onMicDown,
  onMicUp,
}: {
  voiceUnavailable: boolean;
  error: string | null;
  pending: boolean;
  onRetry: () => void;
  input: string;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  isStreaming: boolean;
  onStop: () => void;
  atLimit: boolean;
  speechEnabled: boolean;
  voice: string | null;
  transcribeEnabled: boolean;
  micState: MicState;
  micText: string;
  onMicDown: () => void;
  onMicUp: () => void;
}) {
  const micBusy = micState.kind !== "idle";
  const micRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = micRef.current;
    if (element === null) return;
    function block(event: Event) {
      event.preventDefault();
    }
    element.addEventListener("selectstart", block);
    return () => element.removeEventListener("selectstart", block);
  }, []);
  return (
    <>
      {speechEnabled && <VoiceCredit voice={voice ?? ""} />}

      {voiceUnavailable && (
        <p data-testid="talk-voice-unavailable" className="text-ink-muted text-xs">
          The voice is unavailable right now.
        </p>
      )}

      {error !== null && (
        <div className="flex items-center justify-between gap-3">
          <p
            data-testid="talk-error"
            role="alert"
            className="text-sm text-red-600 dark:text-red-400"
          >
            {error}
          </p>
          {pending && (
            <button
              type="button"
              data-testid="talk-retry"
              onClick={onRetry}
              className="text-accent focus-visible:ring-accent shrink-0 rounded-sm text-sm font-medium underline underline-offset-2 hover:opacity-80 focus-visible:ring-2 focus-visible:outline-none"
            >
              Retry
            </button>
          )}
        </div>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
        className="flex items-center gap-2"
      >
        <input
          data-testid="talk-input"
          type="text"
          value={input}
          onChange={(event) => onInputChange(event.target.value)}
          disabled={isStreaming || micBusy}
          maxLength={TALK_MAX_LINE_LENGTH}
          placeholder="Type here…"
          aria-label="Your message"
          className="border-hairline bg-surface text-ink focus-visible:ring-accent min-h-11 min-w-0 flex-1 rounded-lg border px-3 py-2 text-base focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60"
        />
        {transcribeEnabled && (
          <button
            ref={micRef}
            type="button"
            data-testid="talk-mic"
            data-recording={micState.kind === "recording" ? "true" : "false"}
            disabled={isStreaming || micState.kind === "transcribing"}
            aria-label="Hold to talk"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              onMicDown();
            }}
            onPointerUp={onMicUp}
            onPointerCancel={onMicUp}
            onContextMenu={(event) => event.preventDefault()}
            className="border-hairline text-ink focus-visible:ring-accent min-h-11 w-32 shrink-0 touch-none rounded-lg border px-3 py-2 text-center text-sm font-medium transition-colors select-none [-webkit-touch-callout:none] hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50 data-[recording=true]:border-red-500 data-[recording=true]:text-red-600 dark:hover:bg-white/10 dark:data-[recording=true]:text-red-400"
          >
            {micText}
          </button>
        )}
        {isStreaming ? (
          <button
            type="button"
            data-testid="talk-stop"
            onClick={onStop}
            className="border-hairline text-ink focus-visible:ring-accent min-h-11 shrink-0 rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/10"
          >
            Stop
          </button>
        ) : (
          <button
            type="submit"
            data-testid="talk-send"
            disabled={atLimit || micBusy || input.trim().length === 0}
            className="bg-ink text-paper focus-visible:ring-accent min-h-11 shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
          >
            Send
          </button>
        )}
      </form>
    </>
  );
}

function ReviewPanel({
  pending,
  error,
  review,
  onRetry,
}: {
  pending: boolean;
  error: string | null;
  review: TalkReview | null;
  onRetry: () => void;
}) {
  return (
    <div data-testid="talk-review" className="border-hairline flex flex-col gap-3 border-t pt-3">
      {pending && <p className="text-ink-muted text-sm">Reviewing…</p>}

      {error !== null && (
        <div className="flex items-center justify-between gap-3">
          <p
            data-testid="talk-review-error"
            role="alert"
            className="text-sm text-red-600 dark:text-red-400"
          >
            {error}
          </p>
          <button
            type="button"
            data-testid="talk-review-retry"
            onClick={onRetry}
            className="text-accent focus-visible:ring-accent shrink-0 rounded-sm text-sm font-medium underline underline-offset-2 hover:opacity-80 focus-visible:ring-2 focus-visible:outline-none"
          >
            Retry
          </button>
        </div>
      )}

      {review !== null && (
        <>
          <div>
            <h2 className="text-ink text-sm font-semibold">Corrections</h2>
            {review.corrections.length === 0 ? (
              <p data-testid="talk-review-no-corrections" className="text-ink-muted text-sm">
                Nothing to correct — nice work!
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {review.corrections.map((correction) => (
                  <li
                    key={`${correction.written}-${correction.corrected}`}
                    data-testid="talk-review-correction"
                    className="text-sm"
                  >
                    <span className="text-ink-muted line-through">{correction.written}</span>{" "}
                    <span className="text-ink">{correction.corrected}</span>
                    <p className="text-ink-muted text-xs">{correction.why}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {review.newWords.length > 0 && (
            <div>
              <h2 className="text-ink text-sm font-semibold">New words</h2>
              <ul className="flex flex-col gap-1">
                {review.newWords.map((word) => (
                  <li key={word.text} data-testid="talk-review-word" className="text-sm">
                    {word.text} ({word.reading}) — {word.meaning}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p data-testid="talk-review-encouragement" className="text-ink text-sm">
            {review.encouragement}
          </p>
        </>
      )}
    </div>
  );
}

export function Talk() {
  const config = useAuthedJson("/api/talk/config", talkConfigSchema);
  const [soundOn, toggleSound] = useAutoPlaySound();
  const [topic, setTopic] = useState<TalkTopicId | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [displaySentences, setDisplaySentences] = useState<string[]>([]);
  const [partialRest, setPartialRest] = useState("");
  const [speaking, setSpeaking] = useState<{ turnId: number; index: number } | null>(null);
  const [voiceUnavailable, setVoiceUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<TalkRequest | null>(null);
  const [ended, setEnded] = useState(false);
  const [review, setReview] = useState<TalkReview | null>(null);
  const [reviewPending, setReviewPending] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [micState, setMicState] = useState<MicState>({ kind: "idle" });
  const [elapsed, setElapsed] = useState(0);
  const logRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const accumRef = useRef("");
  const idRef = useRef(0);
  const streamingPartnerIdRef = useRef(0);
  const splitterRef = useRef<SentenceSplitter | null>(null);
  const sentenceIndexRef = useRef(0);
  const displayRef = useRef<string[]>([]);
  const soundOnRef = useRef(soundOn);
  const speechEnabledRef = useRef(false);
  const queueRef = useRef<SpeechQueue | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const autoStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef(0);
  const heldRef = useRef(false);
  const startRef = useRef<() => void>(() => {});
  const stopRef = useRef<() => void>(() => {});
  if (queueRef.current === null) {
    queueRef.current = createSpeechQueue({
      onSpeaking: (item) =>
        setSpeaking(item === null ? null : { turnId: item.turnId, index: item.index }),
      onUnavailable: () => setVoiceUnavailable(true),
    });
  }
  const queue = queueRef.current;
  soundOnRef.current = soundOn;
  speechEnabledRef.current = config?.speechEnabled === true;

  useEffect(
    () => () => {
      abortRef.current?.abort();
      queue.stopAll();
      if (autoStopRef.current !== null) clearTimeout(autoStopRef.current);
      if (tickRef.current !== null) clearInterval(tickRef.current);
      for (const track of streamRef.current?.getTracks() ?? []) track.stop();
    },
    [queue],
  );

  useEffect(() => {
    if (!soundOn) queue.stopAll();
  }, [soundOn, queue]);

  useEffect(() => {
    const element = logRef.current;
    const hasContent = turns.length > 0 || displaySentences.length > 0 || partialRest.length > 0;
    if (element === null || !hasContent) return;
    element.scrollTop = element.scrollHeight;
  }, [turns, displaySentences, partialRest]);

  function makeTurn(role: TalkTurn["role"], text: string): ChatTurn {
    idRef.current += 1;
    return { id: idRef.current, role, text };
  }

  function resetStreamDisplay() {
    accumRef.current = "";
    displayRef.current = [];
    setDisplaySentences([]);
    setPartialRest("");
  }

  function pushDelta(text: string) {
    accumRef.current += text;
    const splitter = splitterRef.current;
    if (splitter === null) return;
    const sentences = splitter.push(text);
    for (const sentence of sentences) {
      displayRef.current.push(sentence);
      if (speechEnabledRef.current && soundOnRef.current) {
        queue.enqueue({
          turnId: streamingPartnerIdRef.current,
          index: sentenceIndexRef.current,
          text: sentence,
        });
      }
      sentenceIndexRef.current += 1;
    }
    if (sentences.length > 0) setDisplaySentences([...displayRef.current]);
    setPartialRest(splitter.peek());
  }

  function enqueueFlush() {
    const flushed = splitterRef.current?.flush() ?? null;
    if (flushed === null) return;
    if (!(speechEnabledRef.current && soundOnRef.current)) return;
    queue.enqueue({
      turnId: streamingPartnerIdRef.current,
      index: sentenceIndexRef.current,
      text: flushed,
    });
    sentenceIndexRef.current += 1;
  }

  function finish(opts: { commit?: string; error?: string; keepPending?: boolean }) {
    setIsStreaming(false);
    abortRef.current = null;
    if (opts.commit !== undefined) {
      const text = opts.commit;
      enqueueFlush();
      const id = streamingPartnerIdRef.current;
      setTurns((prev) => [...prev, { id, role: "partner", text }]);
      setPending(null);
      resetStreamDisplay();
      return;
    }
    resetStreamDisplay();
    if (opts.error !== undefined) setError(opts.error);
    if (opts.keepPending !== true) setPending(null);
  }

  async function runStream(req: TalkRequest) {
    const controller = new AbortController();
    abortRef.current = controller;
    idRef.current += 1;
    streamingPartnerIdRef.current = idRef.current;
    splitterRef.current = createSentenceSplitter();
    sentenceIndexRef.current = 0;
    displayRef.current = [];
    setDisplaySentences([]);
    setPartialRest("");
    setVoiceUnavailable(false);
    accumRef.current = "";
    setError(null);
    setPending(req);
    setIsStreaming(true);
    try {
      const started = await postTalk(req, controller.signal);
      if (started.kind === "redirect") {
        window.location.href = "/login";
        return;
      }
      if (started.kind === "capped") {
        finish({ error: CAP_MESSAGE });
        return;
      }
      if (started.kind === "failed") {
        finish({ error: ERROR_MESSAGE, keepPending: true });
        return;
      }
      const outcome = await readNdjson(started.body, pushDelta);
      if (outcome === "done") finish({ commit: accumRef.current });
      else finish({ error: ERROR_MESSAGE, keepPending: true });
    } catch {
      if (controller.signal.aborted) return;
      finish({ error: ERROR_MESSAGE, keepPending: true });
    }
  }

  function startTopic(id: TalkTopicId) {
    setTopic(id);
    setTurns([]);
    setInput("");
    setError(null);
    void runStream({ kind: "start", topic: id });
  }

  function appendUserLine(line: string) {
    if (topic === null) return;
    if (line.length === 0 || line.length > TALK_MAX_LINE_LENGTH) return;
    if (turns.length >= TALK_MAX_TURNS) return;
    queue.stopAll();
    const history = turns.map((turn) => ({ role: turn.role, text: turn.text }));
    setTurns((prev) => [...prev, makeTurn("user", line)]);
    setError(null);
    setPending(null);
    void runStream({ kind: "reply", topic, history, message: line });
  }

  function send() {
    if (isStreaming || topic === null) return;
    const line = input.trim();
    if (line.length === 0 || line.length > TALK_MAX_LINE_LENGTH) return;
    if (turns.length >= TALK_MAX_TURNS) return;
    setInput("");
    appendUserLine(line);
  }

  async function requestReview() {
    if (topic === null) return;
    setReviewError(null);
    setReviewPending(true);
    const history = turns.map((turn) => ({ role: turn.role, text: turn.text }));
    const outcome = await postTalkReview(topic, history);
    setReviewPending(false);
    applyReviewOutcome(outcome, { setReview, setReviewError });
  }

  function endAndReview() {
    if (topic === null || isStreaming || ended) return;
    setEnded(true);
    void requestReview();
  }

  function clearMicTimers() {
    if (autoStopRef.current !== null) {
      clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
    if (tickRef.current !== null) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }

  function stopTracks() {
    for (const track of streamRef.current?.getTracks() ?? []) track.stop();
    streamRef.current = null;
  }

  async function transcribeClip(blob: Blob, mimeType: string) {
    try {
      const res = await fetch("/api/talk/transcribe", {
        method: "POST",
        headers: { "content-type": mimeType },
        body: blob,
      });
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const raw: unknown = res.ok ? await res.json() : null;
      const parsed = talkTranscribeResponseSchema.safeParse(raw);
      if (!parsed.success) {
        setError(VOICE_ERROR_MESSAGE);
        setMicState({ kind: "idle" });
        return;
      }
      const text = parsed.data.text.trim();
      setMicState({ kind: "idle" });
      if (text.length === 0) {
        setError(NO_SPEECH_MESSAGE);
        return;
      }
      appendUserLine(text);
    } catch {
      setError(VOICE_ERROR_MESSAGE);
      setMicState({ kind: "idle" });
    }
  }

  async function finishRecording(recorder: MediaRecorder) {
    recorderRef.current = null;
    const chunks = chunksRef.current;
    chunksRef.current = [];
    if (Date.now() - startedAtRef.current < MIN_CLIP_MS) {
      setMicState({ kind: "idle" });
      return;
    }
    setMicState({ kind: "transcribing" });
    await transcribeClip(new Blob(chunks, { type: recorder.mimeType }), recorder.mimeType);
  }

  async function startRecording() {
    if (!config?.transcribeEnabled) return;
    if (topic === null || micState.kind !== "idle" || isStreaming) return;
    if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) {
      setError(MIC_ERROR_MESSAGE);
      return;
    }
    queue.stopAll();
    heldRef.current = true;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      heldRef.current = false;
      setError(MIC_ERROR_MESSAGE);
      return;
    }
    if (!heldRef.current) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    streamRef.current = stream;
    chunksRef.current = [];
    const recorder = new MediaRecorder(stream);
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => void finishRecording(recorder);
    recorder.start();
    const startedAt = Date.now();
    startedAtRef.current = startedAt;
    setElapsed(0);
    setError(null);
    setMicState({ kind: "recording", startedAt });
    tickRef.current = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 250);
    autoStopRef.current = setTimeout(() => stopRecording(), MAX_CLIP_MS);
  }

  function stopRecording() {
    if (recorderRef.current === null && !heldRef.current) return;
    heldRef.current = false;
    clearMicTimers();
    stopTracks();
    const recorder = recorderRef.current;
    if (recorder !== null && recorder.state !== "inactive") recorder.stop();
    else setMicState({ kind: "idle" });
  }

  startRef.current = () => void startRecording();
  stopRef.current = stopRecording;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space" || event.repeat) return;
      if (activeElementIsTalkInput()) return;
      event.preventDefault();
      startRef.current();
    }
    function onKeyUp(event: KeyboardEvent) {
      if (event.code !== "Space") return;
      if (activeElementIsTalkInput()) return;
      stopRef.current();
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  function stop() {
    queue.stopAll();
    const text = accumRef.current;
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setPending(null);
    if (text.length > 0) {
      const id = streamingPartnerIdRef.current;
      setTurns((prev) => [...prev, { id, role: "partner", text }]);
    }
    resetStreamDisplay();
  }

  function newTalk() {
    queue.stopAll();
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setTopic(null);
    setTurns([]);
    setInput("");
    setError(null);
    setPending(null);
    setEnded(false);
    setReview(null);
    setReviewPending(false);
    setReviewError(null);
    setVoiceUnavailable(false);
    resetStreamDisplay();
  }

  function replayTurn(turn: ChatTurn) {
    queue.stopAll();
    splitCompleteText(turn.text).forEach((text, index) => {
      queue.enqueue({ turnId: turn.id, index, text });
    });
  }

  if (config === null) return <p className="text-ink-muted text-sm">Loading…</p>;

  if (!config.enabled) {
    return (
      <p data-testid="talk-not-set-up" className="text-ink-muted text-sm">
        Talk isn't set up on this server yet.
      </p>
    );
  }

  if (topic === null) return <Starters onStart={startTopic} />;

  const atLimit = turns.length >= TALK_MAX_TURNS;
  const userTurnCount = turns.filter((turn) => turn.role === "user").length;
  const speechOn = config.speechEnabled && soundOn;
  const streamingSpeakingIndex =
    speaking?.turnId === streamingPartnerIdRef.current ? speaking.index : null;
  const micText = micLabel(micState, elapsed);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 items-center justify-between">
        <h1 className="text-ink text-2xl font-semibold">Talk</h1>
        <div className="flex items-center gap-2">
          {!ended && (
            <button
              type="button"
              data-testid="talk-end-review"
              onClick={endAndReview}
              disabled={isStreaming || userTurnCount < TALK_REVIEW_MIN_USER_LINES}
              aria-label="End and review"
              className="border-hairline text-ink-muted hover:text-ink focus-visible:ring-accent inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-2 py-1.5 text-sm font-medium transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50 sm:px-3 dark:hover:bg-white/10"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="h-5 w-5 sm:hidden"
              >
                <path d="M4 12.5l5 5L20 6" />
              </svg>
              <span className="hidden sm:inline">End and review</span>
            </button>
          )}
          {config.speechEnabled && <AutoPlayToggle on={soundOn} onToggle={toggleSound} />}
          <button
            type="button"
            data-testid="talk-new"
            onClick={newTalk}
            aria-label="New talk"
            className="border-hairline text-ink-muted hover:text-ink focus-visible:ring-accent inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-2 py-1.5 text-sm font-medium transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none sm:px-3 dark:hover:bg-white/10"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="h-5 w-5 sm:hidden"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span className="hidden sm:inline">New talk</span>
          </button>
        </div>
      </div>

      <TalkLog
        turns={turns}
        isStreaming={isStreaming}
        speaking={speaking}
        speechOn={speechOn}
        displaySentences={displaySentences}
        partialRest={partialRest}
        streamingSpeakingIndex={streamingSpeakingIndex}
        onReplay={replayTurn}
        logRef={logRef}
      />

      {ended ? (
        <ReviewPanel
          pending={reviewPending}
          error={reviewError}
          review={review}
          onRetry={() => void requestReview()}
        />
      ) : (
        <div className="flex shrink-0 flex-col gap-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <ActiveTalkFooter
            voiceUnavailable={voiceUnavailable}
            error={error}
            pending={pending !== null}
            onRetry={() => pending !== null && void runStream(pending)}
            input={input}
            onInputChange={setInput}
            onSubmit={send}
            isStreaming={isStreaming}
            onStop={stop}
            atLimit={atLimit}
            speechEnabled={config.speechEnabled}
            voice={config.voice}
            transcribeEnabled={config.transcribeEnabled}
            micState={micState}
            micText={micText}
            onMicDown={() => void startRecording()}
            onMicUp={stopRecording}
          />
        </div>
      )}
    </div>
  );
}
