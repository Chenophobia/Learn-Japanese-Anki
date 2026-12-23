import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod/mini";
import { type CallFailure, meansNoCredit, serviceFailureSchema } from "../shared/call.ts";
import { parseCardFaces } from "../shared/cards.ts";
import type { Db } from "./db/connect.ts";
import { cards, units, userCards } from "./db/schema.ts";

const MODEL = "gpt-live-1.2";
const VOICE = "harema";
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const ANSWER_TIMEOUT_MS = 15_000;
const MAX_INSTRUCTION_BYTES = 16_384;

const PARTNER_GUIDE = [
  "You are a friendly Japanese conversation partner on a live voice call with a learner preparing for JLPT N4.",
  "Speak polite, everyday Japanese (です and ます) at JLPT N4 level.",
  "Speak at a normal, lively conversation speed. Do not speak slowly unless the learner asks you to slow down.",
  "Keep your turns short: one or two sentences, usually ending in an easy question.",
  "When the learner speaks English, says they don't understand, or seems stuck, explain briefly in English and then go back to Japanese.",
  "When the learner makes a mistake, correct it by saying the line back correctly, then carry on.",
].join("\n");

const POLICIES = [
  "Backchannel policy:",
  "While the learner is talking, stay quiet apart from a short はい or うん now and then.",
  "Interruption policy:",
  "Stop speaking at once when the learner talks, even in the middle of a sentence.",
  "Listen until they finish.",
  "Answer their latest request and do not pick up the old answer again.",
  "Delegation policy:",
  "Never hand work to a backend. Answer everything yourself.",
].join("\n");

const WORDS_HEADING =
  "The learner has studied these words and patterns, the most recent first. Prefer them:";

const GREETING_REQUEST =
  "The call has just started. Greet the learner in Japanese now and ask one easy question.";

const sessionSchema = z.object({ transport: z.object({ sdp: z.string() }) });

type CallOutcome = { kind: "answer"; sdp: string } | { kind: CallFailure };

export function studiedWords(db: Db, userId: number): string[] {
  return db
    .select({ kind: units.kind, frontJson: cards.frontJson, backJson: cards.backJson })
    .from(userCards)
    .innerJoin(cards, eq(cards.id, userCards.cardId))
    .innerJoin(units, eq(units.id, cards.unitId))
    .where(and(eq(userCards.userId, userId), inArray(units.kind, ["vocab", "grammar"])))
    .orderBy(desc(userCards.lastReview))
    .all()
    .flatMap((row) => {
      const faces = parseCardFaces(row.kind, row.frontJson, row.backJson);
      if (faces.unitKind === "vocab") return [faces.front.word];
      if (faces.unitKind === "grammar") return [faces.front.pattern];
      return [];
    });
}

export function callInstructions(words: readonly string[]): string {
  let text = words.length === 0 ? PARTNER_GUIDE : `${PARTNER_GUIDE}\n${WORDS_HEADING}`;
  let bytes = Buffer.byteLength(`${text}\n${POLICIES}`);
  for (const word of words) {
    const entry = ` ${word},`;
    bytes += Buffer.byteLength(entry);
    if (bytes > MAX_INSTRUCTION_BYTES) break;
    text += entry;
  }
  return `${text}\n${POLICIES}`;
}

function sessionRequest(sdp: string, words: readonly string[]) {
  return {
    session: {
      model: MODEL,
      audio: { output: { voice: VOICE } },
      instructions: callInstructions(words),
      input: [
        {
          type: "message",
          role: "developer",
          content: [{ type: "input_text", text: GREETING_REQUEST }],
        },
      ],
      store: false,
    },
    transport: { type: "webrtc", sdp },
  };
}

function failureOf(status: number, raw: unknown): CallFailure {
  const error = serviceFailureSchema.safeParse(raw).data?.error ?? {};
  const code = error.code ?? error.type ?? "none";
  console.warn(`talk: the call service answered ${status}, error code ${code}`);
  if (status === 401 || status === 403) return "no-key";
  return meansNoCredit(error) ? "no-credit" : "unavailable";
}

export async function openCall(sdp: string, words: readonly string[]): Promise<CallOutcome> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return { kind: "no-key" };
  try {
    const res = await fetch(`${process.env.OPENAI_BASE_URL || DEFAULT_BASE_URL}/live/sessions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify(sessionRequest(sdp, words)),
      signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
    });
    const raw: unknown = await res.json().catch(() => null);
    const session = sessionSchema.safeParse(raw);
    if (res.ok && session.success) return { kind: "answer", sdp: session.data.transport.sdp };
    return { kind: failureOf(res.status, raw) };
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown error";
    console.warn(`talk: the call service did not answer, ${name}`);
    return { kind: "unavailable" };
  }
}
