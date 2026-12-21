import { useEffect, useRef, useState } from "react";
import {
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
} from "../../shared/talk.ts";
import { useAuthedJson } from "../shell/useAuthedJson.ts";

type ChatTurn = { id: number; role: TalkTurn["role"]; text: string };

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
  const [topic, setTopic] = useState<TalkTopicId | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [partial, setPartial] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<TalkRequest | null>(null);
  const [ended, setEnded] = useState(false);
  const [review, setReview] = useState<TalkReview | null>(null);
  const [reviewPending, setReviewPending] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const accumRef = useRef("");
  const idRef = useRef(0);

  useEffect(() => () => abortRef.current?.abort(), []);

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

  function send() {
    if (isStreaming || topic === null) return;
    const line = input.trim();
    if (line.length === 0 || line.length > TALK_MAX_LINE_LENGTH) return;
    if (turns.length >= TALK_MAX_TURNS) return;
    const history = turns.map((turn) => ({ role: turn.role, text: turn.text }));
    setTurns((prev) => [...prev, makeTurn("user", line)]);
    setInput("");
    setError(null);
    setPending(null);
    void runStream({ kind: "reply", topic, history, message: line });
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
    setEnded(false);
    setReview(null);
    setReviewPending(false);
    setReviewError(null);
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

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h1 className="text-ink text-2xl font-semibold">Talk</h1>
        <div className="flex items-center gap-2">
          {!ended && (
            <button
              type="button"
              data-testid="talk-end-review"
              onClick={endAndReview}
              disabled={isStreaming || userTurnCount < TALK_REVIEW_MIN_USER_LINES}
              className="border-hairline text-ink-muted hover:text-ink focus-visible:ring-accent rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50 dark:hover:bg-white/10"
            >
              End and review
            </button>
          )}
          <button
            type="button"
            data-testid="talk-new"
            onClick={newTalk}
            className="border-hairline text-ink-muted hover:text-ink focus-visible:ring-accent rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/10"
          >
            New talk
          </button>
        </div>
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

      {ended ? (
        <ReviewPanel
          pending={reviewPending}
          error={reviewError}
          review={review}
          onRetry={() => void requestReview()}
        />
      ) : (
        <>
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
              data-testid="talk-input"
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              disabled={isStreaming}
              maxLength={TALK_MAX_LINE_LENGTH}
              placeholder="Type in Japanese…"
              aria-label="Your message"
              className="border-hairline bg-surface text-ink focus-visible:ring-accent flex-1 rounded-lg border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60"
            />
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
                disabled={atLimit || input.trim().length === 0}
                className="bg-ink text-paper focus-visible:ring-accent shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
              >
                Send
              </button>
            )}
          </form>
        </>
      )}
    </div>
  );
}
