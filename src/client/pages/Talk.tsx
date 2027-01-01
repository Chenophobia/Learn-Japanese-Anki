import { useEffect, useRef, useState } from "react";
import { CALL_END_LINES, type CallState, formatCallTime } from "../../shared/call.ts";
import { endActiveCall, setCallMuted, startCall } from "../call/liveCall.ts";
import { pageShown } from "../shell/numbers.ts";

type CallOn = Exclude<CallState, { kind: "ready" | "over" }>;
type CallOver = Extract<CallState, { kind: "over" }>;

const CALL_BUTTON =
  "focus-visible:ring-accent focus-visible:ring-offset-paper short:min-h-12 min-h-16 rounded-lg px-4 text-lg font-medium transition-[opacity,transform] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97]";

function statusOf(state: CallOn): string {
  if (state.kind === "asking") return "Allow the microphone to start the call";
  if (state.kind === "connecting") return "Connecting…";
  if (state.speaking) return "Speaking";
  return state.muted ? "Muted" : "Listening";
}

function OnCall({ state }: { state: CallOn }) {
  return (
    <>
      <div>
        <p
          data-testid="call-status"
          aria-live="polite"
          className="text-ink text-2xl font-medium text-balance"
        >
          {statusOf(state)}
        </p>
        <p data-testid="call-time" className="text-ink-muted text-xl tabular-nums">
          {formatCallTime(state.kind === "live" ? state.seconds : 0)}
        </p>
      </div>
      <div className="grid w-full max-w-sm grid-cols-2 gap-4">
        <button
          type="button"
          data-testid="call-mute"
          onClick={() => setCallMuted(!state.muted)}
          className={`${CALL_BUTTON} border-hairline bg-surface text-ink border`}
        >
          {state.muted ? "Unmute" : "Mute"}
        </button>
        <button
          type="button"
          data-testid="call-hangup"
          onClick={() => void endActiveCall()}
          className={`${CALL_BUTTON} bg-again text-paper`}
        >
          Hang up
        </button>
      </div>
    </>
  );
}

function CallSummary({ state }: { state: CallOver }) {
  const line = CALL_END_LINES[state.end];
  return (
    <div role="status" className="text-ink text-balance">
      {state.seconds !== null && (
        <p data-testid="call-length">Call ended. It lasted {formatCallTime(state.seconds)}.</p>
      )}
      {line !== null && <p data-testid="call-line">{line}</p>}
    </div>
  );
}

export function Talk() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [state, setState] = useState<CallState>({ kind: "ready" });

  useEffect(
    () => () => {
      void endActiveCall();
    },
    [],
  );

  useEffect(pageShown, []);

  function call() {
    if (audioRef.current) startCall({ audio: audioRef.current, onState: setState });
  }

  return (
    <div className="flex flex-1 flex-col">
      <h1 className="text-ink text-2xl font-semibold">Talk</h1>
      <p className="text-ink-muted mt-1 text-sm">Call your partner and talk in Japanese.</p>
      <div className="short:gap-3 short:py-2 flex flex-1 flex-col items-center justify-center gap-8 py-6 text-center">
        {state.kind !== "ready" && state.kind !== "over" ? (
          <OnCall state={state} />
        ) : (
          <>
            {state.kind === "over" && <CallSummary state={state} />}
            <button
              type="button"
              data-testid="call-start"
              onClick={call}
              className={`${CALL_BUTTON} bg-ink text-paper w-full max-w-sm`}
            >
              Call
            </button>
          </>
        )}
      </div>
      <audio ref={audioRef} autoPlay data-testid="call-audio">
        <track kind="captions" />
      </audio>
    </div>
  );
}
