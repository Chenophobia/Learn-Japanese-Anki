import { z } from "zod/mini";

const CALL_MINUTES = 30;
const SILENCE_MINUTES = 2;
const MINUTE_MS = 60_000;

export const callRequestSchema = z.object({ sdp: z.string().check(z.minLength(1)) });

export const callAnswerSchema = z.object({ sdp: z.string() });
export type CallAnswer = z.infer<typeof callAnswerSchema>;

export const callFailureSchema = z.object({
  error: z.enum(["no-key", "no-credit", "unavailable"]),
});
export type CallFailure = z.infer<typeof callFailureSchema>["error"];

export type CallEnd =
  | CallFailure
  | "hung-up"
  | "time-limit"
  | "silence"
  | "lost"
  | "stopped"
  | "mic-refused"
  | "mic-missing"
  | "mic-busy"
  | "mic-failed"
  | "mic-unanswered"
  | "no-media-devices";

export const CALL_END_LINES: Record<CallEnd, string | null> = {
  "hung-up": null,
  "time-limit": `A call ends after ${CALL_MINUTES} minutes.`,
  silence: `Nobody spoke for ${SILENCE_MINUTES} minutes, so the call ended.`,
  lost: "The connection was lost.",
  stopped: "The call service stopped the call.",
  "mic-refused": "The microphone is blocked. Allow it for this site, then call again.",
  "mic-missing": "No microphone was found. Connect one, then call again.",
  "mic-busy": "Another program is using the microphone. Close it, then call again.",
  "mic-failed": "The microphone did not start. Check that it works, then call again.",
  "mic-unanswered":
    "The microphone was not allowed. Press Call again and choose Allow when your browser asks.",
  "no-media-devices":
    "This browser cannot use a microphone here. Open this page in Chrome, Edge or Safari.",
  "no-key": "Calls are not set up on this server.",
  "no-credit": "There is no credit left for calls.",
  unavailable: "The call could not connect. The service may be down, so try again later.",
};

const MICROPHONE_ENDS = new Map<string, CallEnd>([
  ["NotAllowedError", "mic-refused"],
  ["NotFoundError", "mic-missing"],
  ["NotReadableError", "mic-busy"],
]);

export function microphoneEnd(error: unknown): CallEnd {
  const name = error instanceof Error ? error.name : "";
  return MICROPHONE_ENDS.get(name) ?? "mic-failed";
}

export type CallState =
  | { kind: "ready" }
  | { kind: "asking"; muted: boolean }
  | { kind: "connecting"; muted: boolean }
  | { kind: "live"; muted: boolean; speaking: boolean; seconds: number }
  | { kind: "over"; end: CallEnd; seconds: number | null };

export function reachedLimit(call: {
  now: number;
  startedAt: number;
  lastSpokenAt: number;
}): "time-limit" | "silence" | null {
  if (call.now - call.startedAt >= CALL_MINUTES * MINUTE_MS) return "time-limit";
  if (call.now - call.lastSpokenAt >= SILENCE_MINUTES * MINUTE_MS) return "silence";
  return null;
}

export function formatCallTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const serviceErrorSchema = z.object({
  code: z.nullish(z.string()),
  type: z.nullish(z.string()),
});

export const serviceFailureSchema = z.object({ error: serviceErrorSchema });

const NO_CREDIT_CODES = new Set([
  "insufficient_quota",
  "credit_balance_exhausted",
  "organization_spend_limit_exceeded",
  "project_spend_limit_exceeded",
  "api_key_spend_limit_exceeded",
  "organization_usage_limit_exceeded",
]);

export function meansNoCredit(error: z.infer<typeof serviceErrorSchema>): boolean {
  return NO_CREDIT_CODES.has(error.code ?? "") || error.type === "insufficient_quota";
}

const callEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("session.started") }),
  z.object({ type: z.literal("session.closed"), reason: z.nullish(z.string()) }),
  z.object({ type: z.literal("session.input_transcript.delta") }),
  z.object({ type: z.literal("session.output_transcript.delta") }),
  z.object({
    type: z.literal("session.delegation.created"),
    delegation: z.object({ id: z.string() }),
  }),
  z.object({ type: z.literal("error"), error: serviceErrorSchema }),
]);
export type CallEvent = z.infer<typeof callEventSchema>;

export function parseCallEvent(text: string): CallEvent | null {
  try {
    const raw: unknown = JSON.parse(text);
    return callEventSchema.safeParse(raw).data ?? null;
  } catch {
    return null;
  }
}
