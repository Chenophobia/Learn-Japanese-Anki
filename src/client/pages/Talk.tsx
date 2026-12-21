import { useEffect, useRef, useState } from "react";
import {
  TALK_MAX_LINE_LENGTH,
  TALK_MAX_TURNS,
  TALK_TOPICS,
  type TalkTopicId,
  type TalkTurn,
  talkConfigSchema,
  talkStreamEventSchema,
  talkTranscribeResponseSchema,
} from "../../shared/talk.ts";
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

function TurnBubble({ speaker, text }: { speaker: TalkTurn["role"]; text: string }) {
  const mine = speaker === "user";
  return (
    <div
      data-testid="talk-turn"
      data-role={speaker}
      className={`max-w-[85%] rounded-lg border px-3 py-2 text-sm break-words whitespace-pre-wrap ${
        mine
          ? "border-accent/30 bg-accent/15 text-ink self-end"
          : "border-hairline bg-surface text-ink self-start"
      }`}
    >
      {text}
    </div>
  );
}

function Starters({ onStart }: { onStart: (id: TalkTopicId) => void }) {
  return (
    <>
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
    </>
  );
}

export function Talk() {
  const config = useAuthedJson("/api/talk/config", talkConfigSchema);
  const [topic, setTopic] = useState<TalkTopicId | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [partial, setPartial] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<TalkRequest | null>(null);
  const [micState, setMicState] = useState<MicState>({ kind: "idle" });
  const [elapsed, setElapsed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const accumRef = useRef("");
  const idRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const autoStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef(0);
  const heldRef = useRef(false);
  const startRef = useRef<() => void>(() => {});
  const stopRef = useRef<() => void>(() => {});

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (autoStopRef.current !== null) clearTimeout(autoStopRef.current);
      if (tickRef.current !== null) clearInterval(tickRef.current);
      for (const track of streamRef.current?.getTracks() ?? []) track.stop();
    },
    [],
  );

  function makeTurn(role: TalkTurn["role"], text: string): ChatTurn {
    idRef.current += 1;
    return { id: idRef.current, role, text };
  }

  function pushDelta(text: string) {
    accumRef.current += text;
    setPartial(accumRef.current);
  }

  function finish(opts: { commit?: string; error?: string; keepPending?: boolean }) {
    setIsStreaming(false);
    setPartial("");
    accumRef.current = "";
    abortRef.current = null;
    if (opts.commit !== undefined) {
      const text = opts.commit;
      setTurns((prev) => [...prev, makeTurn("partner", text)]);
      setPending(null);
      return;
    }
    if (opts.error !== undefined) setError(opts.error);
    if (opts.keepPending !== true) setPending(null);
  }

  async function runStream(req: TalkRequest) {
    const controller = new AbortController();
    abortRef.current = controller;
    accumRef.current = "";
    setError(null);
    setPending(req);
    setIsStreaming(true);
    setPartial("");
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
      if (document.activeElement === inputRef.current) return;
      event.preventDefault();
      startRef.current();
    }
    function onKeyUp(event: KeyboardEvent) {
      if (event.code !== "Space") return;
      if (document.activeElement === inputRef.current) return;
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
    const text = accumRef.current;
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setPartial("");
    accumRef.current = "";
    setPending(null);
    if (text.length > 0) setTurns((prev) => [...prev, makeTurn("partner", text)]);
  }

  function newTalk() {
    abortRef.current?.abort();
    abortRef.current = null;
    accumRef.current = "";
    setIsStreaming(false);
    setPartial("");
    setTopic(null);
    setTurns([]);
    setInput("");
    setError(null);
    setPending(null);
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
  const micBusy = micState.kind !== "idle";
  const micText = micLabel(micState, elapsed);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h1 className="text-ink text-2xl font-semibold">Talk</h1>
        <button
          type="button"
          data-testid="talk-new"
          onClick={newTalk}
          className="border-hairline text-ink-muted hover:text-ink focus-visible:ring-accent rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/10"
        >
          New talk
        </button>
      </div>

      <div
        data-testid="talk-log"
        aria-live="polite"
        className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto"
      >
        {turns.map((turn) => (
          <TurnBubble key={turn.id} speaker={turn.role} text={turn.text} />
        ))}
        {isStreaming && <TurnBubble key="streaming" speaker="partner" text={partial} />}
      </div>

      {error !== null && (
        <div className="flex items-center justify-between gap-3">
          <p
            data-testid="talk-error"
            role="alert"
            className="text-sm text-red-600 dark:text-red-400"
          >
            {error}
          </p>
          {pending !== null && (
            <button
              type="button"
              data-testid="talk-retry"
              onClick={() => void runStream(pending)}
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
          send();
        }}
        className="flex items-center gap-2"
      >
        <input
          ref={inputRef}
          data-testid="talk-input"
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          disabled={isStreaming || micBusy}
          maxLength={TALK_MAX_LINE_LENGTH}
          placeholder="Type in Japanese…"
          aria-label="Your message"
          className="border-hairline bg-surface text-ink focus-visible:ring-accent flex-1 rounded-lg border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60"
        />
        {config.transcribeEnabled && (
          <button
            type="button"
            data-testid="talk-mic"
            data-recording={micState.kind === "recording" ? "true" : "false"}
            disabled={isStreaming || micState.kind === "transcribing"}
            aria-label="Hold to talk"
            onPointerDown={() => void startRecording()}
            onPointerUp={stopRecording}
            onPointerLeave={stopRecording}
            onPointerCancel={stopRecording}
            className="border-hairline text-ink focus-visible:ring-accent shrink-0 rounded-lg border px-3 py-2 text-sm font-medium transition-colors select-none hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50 data-[recording=true]:border-red-500 data-[recording=true]:text-red-600 dark:hover:bg-white/10 dark:data-[recording=true]:text-red-400"
          >
            {micText}
          </button>
        )}
        {isStreaming ? (
          <button
            type="button"
            data-testid="talk-stop"
            onClick={stop}
            className="border-hairline text-ink focus-visible:ring-accent shrink-0 rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/10"
          >
            Stop
          </button>
        ) : (
          <button
            type="submit"
            data-testid="talk-send"
            disabled={atLimit || micBusy || input.trim().length === 0}
            className="bg-ink text-paper focus-visible:ring-accent shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
          >
            Send
          </button>
        )}
      </form>
    </div>
  );
}
