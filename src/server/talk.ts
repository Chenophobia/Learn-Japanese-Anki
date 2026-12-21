import Anthropic from "@anthropic-ai/sdk";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod/mini";
import { parseCardFaces } from "../shared/cards.ts";
import {
  buildLearnerNote,
  buildPartnerInstructions,
  buildReviewInstructions,
  type KnownWord,
  type TalkReview,
  type TalkStreamEvent,
  type TalkTopic,
  type TalkTurn,
  talkReviewSchema,
} from "../shared/talk.ts";
import type { Db } from "./db/connect.ts";
import { cards, units, userCards } from "./db/schema.ts";
import { utcDayStart } from "./utc-day.ts";
import { fetchAudioQuery, fetchSpeakerName, fetchSynthesis } from "./voicevox.ts";

const KNOWN_WORD_KINDS = ["vocab", "grammar"];
const DEFAULT_MODEL = "claude-haiku-5-5";
const DEFAULT_DAILY_TURNS = 200;
const MAX_REPLY_TOKENS = 1024;
const MAX_REVIEW_TOKENS = 1024;
const OPEN_TRIGGER =
  "(The talk is just starting. Greet the learner and begin, following your instructions.)";
const REVIEW_OUTPUT_FORMAT = {
  type: "json_schema",
  schema: z.toJSONSchema(talkReviewSchema),
} as const;

function knownWordFromFaces(faces: ReturnType<typeof parseCardFaces>): KnownWord {
  switch (faces.unitKind) {
    case "vocab":
      return { kind: faces.unitKind, text: faces.front.word };
    case "grammar":
      return { kind: faces.unitKind, text: faces.front.pattern };
    case "kana":
    case "kanji":
      throw new Error(`unexpected unit kind "${faces.unitKind}" among known words`);
  }
}

export function knownWords(db: Db, userId: number): KnownWord[] {
  const rows = db
    .select({ kind: units.kind, frontJson: cards.frontJson, backJson: cards.backJson })
    .from(userCards)
    .innerJoin(cards, eq(cards.id, userCards.cardId))
    .innerJoin(units, eq(units.id, cards.unitId))
    .where(and(eq(userCards.userId, userId), inArray(units.kind, KNOWN_WORD_KINDS)))
    .all();

  return rows.map((row) =>
    knownWordFromFaces(parseCardFaces(row.kind, row.frontJson, row.backJson)),
  );
}

export function talkEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

const DEFAULT_SPEAKER = 2;
const SPEECH_SPEED = 0.9;
const SPEECH_PRE_PHONEME_LENGTH = 0.3;

export function speechEnabled(): boolean {
  return Boolean(process.env.VOICEVOX_URL);
}

function voicevoxSpeaker(): number {
  return Number(process.env.VOICEVOX_SPEAKER ?? String(DEFAULT_SPEAKER));
}

let cachedVoiceName: string | null = null;

export function resetVoiceNameCacheForTests(): void {
  cachedVoiceName = null;
}

export async function talkVoiceName(): Promise<string | null> {
  if (!speechEnabled()) return null;
  if (cachedVoiceName !== null) return cachedVoiceName;
  try {
    const name = await fetchSpeakerName(process.env.VOICEVOX_URL ?? "", voicevoxSpeaker());
    cachedVoiceName = name;
    return name;
  } catch {
    return null;
  }
}

export async function synthesizeSentence(text: string): Promise<Buffer | null> {
  if (!speechEnabled()) return null;
  const url = process.env.VOICEVOX_URL ?? "";
  const speaker = voicevoxSpeaker();
  try {
    const query = await fetchAudioQuery(url, text, speaker);
    query.speedScale = SPEECH_SPEED;
    query.prePhonemeLength = SPEECH_PRE_PHONEME_LENGTH;
    return await fetchSynthesis(url, query, speaker);
  } catch {
    return null;
  }
}

function talkModel(): string {
  return process.env.CLAUDE_MODEL ?? DEFAULT_MODEL;
}

function dailyTurnLimit(): number {
  const parsed = Number(process.env.TALK_DAILY_TURNS);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_DAILY_TURNS;
}

type DailyCount = { day: number; count: number };

const dailyTurns = new Map<number, DailyCount>();

function dailyCount(userId: number, now: Date): number {
  const day = utcDayStart(now).getTime();
  const entry = dailyTurns.get(userId);
  return entry && entry.day === day ? entry.count : 0;
}

export function talkTurnAllowed(userId: number, now: Date): boolean {
  return dailyCount(userId, now) < dailyTurnLimit();
}

export function recordTalkTurn(userId: number, now: Date): void {
  const day = utcDayStart(now).getTime();
  dailyTurns.set(userId, { day, count: dailyCount(userId, now) + 1 });
}

function toMessageParams(
  history: readonly TalkTurn[],
  message: string | undefined,
): Anthropic.MessageParam[] {
  const turns = message === undefined ? history : [...history, { role: "user", text: message }];
  if (turns.length === 0) return [{ role: "user", content: OPEN_TRIGGER }];
  return turns.map((turn) => ({
    role: turn.role === "partner" ? "assistant" : "user",
    content: turn.text,
  }));
}

export async function* streamTalkReply(options: {
  topic: TalkTopic;
  knownWords: readonly KnownWord[];
  history: readonly TalkTurn[];
  message?: string;
  signal?: AbortSignal;
}): AsyncGenerator<TalkStreamEvent> {
  const client = new Anthropic();
  const system = `${buildPartnerInstructions(options.topic)} ${buildLearnerNote(options.knownWords)}`;

  try {
    const stream = client.messages.stream(
      {
        model: talkModel(),
        max_tokens: MAX_REPLY_TOKENS,
        system,
        messages: toMessageParams(options.history, options.message),
        output_config: { effort: "low" },
      },
      { signal: options.signal },
    );

    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        yield { type: "delta", text: event.delta.text };
      }
    }

    const final = await stream.finalMessage();
    if (final.stop_reason === "refusal" || final.stop_reason === "max_tokens") {
      yield { type: "error" };
      return;
    }
    yield { type: "done" };
  } catch {
    yield { type: "error" };
  }
}

export type TalkReviewOutcome = { kind: "ok"; review: TalkReview } | { kind: "error" };

export async function talkReview(options: {
  topic: TalkTopic;
  knownWords: readonly KnownWord[];
  history: readonly TalkTurn[];
}): Promise<TalkReviewOutcome> {
  const client = new Anthropic();
  const system = `${buildReviewInstructions(options.topic)} ${buildLearnerNote(options.knownWords)}`;

  try {
    const response = await client.messages.create({
      model: talkModel(),
      max_tokens: MAX_REVIEW_TOKENS,
      system,
      messages: toMessageParams(options.history, undefined),
      output_config: { effort: "low", format: REVIEW_OUTPUT_FORMAT },
    });
    if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") {
      return { kind: "error" };
    }
    const block = response.content.find((candidate) => candidate.type === "text");
    if (!block) return { kind: "error" };
    const raw: unknown = JSON.parse(block.text);
    const parsed = talkReviewSchema.safeParse(raw);
    if (!parsed.success) return { kind: "error" };
    return { kind: "ok", review: parsed.data };
  } catch {
    return { kind: "error" };
  }
}
