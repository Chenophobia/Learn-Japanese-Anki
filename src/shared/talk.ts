import { z } from "zod/mini";
import type { unitKindSchema } from "./cards.ts";

const talkTopicIdSchema = z.enum([
  "free",
  "introductions",
  "restaurant",
  "shopping",
  "directions",
  "weekend",
]);
export type TalkTopicId = z.infer<typeof talkTopicIdSchema>;

export type TalkTopic = { id: TalkTopicId; label: string; situation: string };

export const TALK_TOPICS: readonly TalkTopic[] = [
  { id: "free", label: "Free talk", situation: "a free-flowing conversation about anything" },
  {
    id: "introductions",
    label: "Introducing yourself",
    situation: "introducing yourself to someone new",
  },
  {
    id: "restaurant",
    label: "At a restaurant",
    situation: "ordering food and drink at a restaurant",
  },
  { id: "shopping", label: "Shopping", situation: "shopping for something in a store" },
  { id: "directions", label: "Asking the way", situation: "asking someone for directions" },
  { id: "weekend", label: "Weekend plans", situation: "talking about weekend plans" },
];

export function talkTopicById(id: TalkTopicId): TalkTopic {
  const topic = TALK_TOPICS.find((candidate) => candidate.id === id);
  if (!topic) throw new Error(`unknown talk topic "${id}"`);
  return topic;
}

const talkRoleSchema = z.enum(["user", "partner"]);
const talkTurnSchema = z.object({ role: talkRoleSchema, text: z.string() });
export type TalkTurn = z.infer<typeof talkTurnSchema>;

export const TALK_MAX_TURNS = 60;
export const TALK_MAX_LINE_LENGTH = 500;
export const TALK_SPEECH_MAX_CHARS = 200;

export const talkStartRequestSchema = z.object({ topic: talkTopicIdSchema });
export const talkReplyRequestSchema = z.object({
  topic: talkTopicIdSchema,
  history: z.array(talkTurnSchema),
  message: z.string(),
});

export function talkHistoryValid(lines: readonly string[]): boolean {
  return (
    lines.length <= TALK_MAX_TURNS && lines.every((text) => text.length <= TALK_MAX_LINE_LENGTH)
  );
}

export const talkSpeechRequestSchema = z.object({ text: z.string() });

export const talkStreamEventSchema = z.union([
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("done") }),
  z.object({ type: z.literal("error") }),
]);
export type TalkStreamEvent = z.infer<typeof talkStreamEventSchema>;

export const talkConfigSchema = z.object({
  enabled: z.boolean(),
  speechEnabled: z.boolean(),
  voice: z.union([z.string(), z.null()]),
  transcribeEnabled: z.boolean(),
});
export type TalkConfigData = z.infer<typeof talkConfigSchema>;

export const talkTranscribeResponseSchema = z.object({ text: z.string() });
export type TalkTranscribeResponse = z.infer<typeof talkTranscribeResponseSchema>;

export const talkReviewRequestSchema = z.object({
  topic: talkTopicIdSchema,
  history: z.array(talkTurnSchema),
});

export const TALK_REVIEW_MIN_USER_LINES = 2;

const TALK_MAX_CORRECTIONS = 3;
const TALK_MAX_NEW_WORDS = 5;
const TALK_MAX_ENCOURAGEMENT_LENGTH = 300;

const talkCorrectionSchema = z.object({
  written: z.string(),
  corrected: z.string(),
  why: z.string(),
});

const talkNewWordSchema = z.object({
  text: z.string(),
  reading: z.string(),
  meaning: z.string(),
});

export const talkReviewSchema = z.object({
  corrections: z.array(talkCorrectionSchema).check(z.maxLength(TALK_MAX_CORRECTIONS)),
  newWords: z.array(talkNewWordSchema).check(z.maxLength(TALK_MAX_NEW_WORDS)),
  encouragement: z.string().check(z.maxLength(TALK_MAX_ENCOURAGEMENT_LENGTH)),
});
export type TalkReview = z.infer<typeof talkReviewSchema>;

export function buildReviewInstructions(topic: TalkTopic): string {
  return [
    "You are reviewing a Japanese conversation practice session for a learner studying for JLPT N4.",
    `The topic was: ${topic.situation}.`,
    "Look only at the learner's own lines for mistakes to correct.",
    `List up to ${TALK_MAX_CORRECTIONS} corrections, each with exactly what the learner wrote, the corrected Japanese, and one English sentence saying why.`,
    "If the learner made no mistakes, return an empty corrections list: never invent one.",
    `List up to ${TALK_MAX_NEW_WORDS} words or grammar patterns you used that are not in the learner's known list below, each with its reading and English meaning.`,
    "If you used none, return an empty list.",
    "Write exactly one encouraging English sentence about the learner's effort.",
    "Output only the fields asked for: no extra commentary, no markdown.",
  ].join(" ");
}

export function buildPartnerInstructions(topic: TalkTopic): string {
  return [
    "You are a friendly Japanese conversation partner for a learner studying for JLPT N4.",
    "Speak polite です／ます Japanese.",
    "Use only N4 grammar and vocabulary or simpler.",
    "Reply with one or two short sentences.",
    "Usually end your reply with a question.",
    `The topic is: ${topic.situation}.`,
    "Prefer the words and grammar the learner already knows, listed below, and bring in at most one new word or pattern this turn.",
    "Do not lecture the learner about mistakes: if their line has an error, repeat it back correctly as a natural part of your reply.",
    "If the learner's line does not make sense, ask them to say it again.",
    "Output plain Japanese only: no romaji, no English, no lists, no markup, no emoji.",
  ].join(" ");
}

export type KnownWord = { kind: z.infer<typeof unitKindSchema>; text: string };

export function buildLearnerNote(words: readonly KnownWord[]): string {
  if (words.length === 0) {
    return "The learner has not yet learned any words or grammar patterns.";
  }
  const lines = words.map((word) => `${word.text} (${word.kind})`);
  return `The learner already knows these words and patterns: ${lines.join(", ")}.`;
}

const OPEN_QUOTES = new Set(["「", "『"]);
const CLOSE_QUOTES = new Set(["」", "』"]);
const SENTENCE_END_MARKS = new Set(["。", "！", "？", "!", "?"]);

function nextQuoteDepth(depth: number, ch: string): number {
  if (OPEN_QUOTES.has(ch)) return depth + 1;
  if (CLOSE_QUOTES.has(ch)) return Math.max(0, depth - 1);
  return depth;
}

function isSentenceBoundary(ch: string, depth: number): boolean {
  if (depth !== 0) return false;
  return SENTENCE_END_MARKS.has(ch) || ch === "\n";
}

export type SentenceSplitter = {
  push: (piece: string) => string[];
  peek: () => string;
  flush: () => string | null;
};

export function createSentenceSplitter(): SentenceSplitter {
  let buffer = "";
  let quoteDepth = 0;

  function push(piece: string): string[] {
    buffer += piece;
    const sentences: string[] = [];
    let start = 0;
    for (let i = 0; i < buffer.length; i++) {
      const ch = buffer.charAt(i);
      quoteDepth = nextQuoteDepth(quoteDepth, ch);
      if (!isSentenceBoundary(ch, quoteDepth)) continue;
      const end = ch === "\n" ? i : i + 1;
      const sentence = buffer.slice(start, end).trim();
      if (sentence.length > 0) sentences.push(sentence);
      start = i + 1;
    }
    buffer = buffer.slice(start);
    return sentences;
  }

  function peek(): string {
    return buffer.trim();
  }

  function flush(): string | null {
    const sentence = buffer.trim();
    buffer = "";
    quoteDepth = 0;
    return sentence.length > 0 ? sentence : null;
  }

  return { push, peek, flush };
}

export function splitCompleteText(text: string): string[] {
  const splitter = createSentenceSplitter();
  const sentences = splitter.push(text);
  const rest = splitter.flush();
  return rest !== null ? [...sentences, rest] : sentences;
}
