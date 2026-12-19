import { z } from "zod/mini";

export const unitKindSchema = z.enum(["kana", "kanji", "vocab", "grammar"]);
export type UnitKind = z.infer<typeof unitKindSchema>;

export const practiceKindSchema = z.enum(["all", "kana", "kanji", "vocab", "grammar"]);
export type PracticeKind = z.infer<typeof practiceKindSchema>;
export const PRACTICE_KINDS: readonly PracticeKind[] = practiceKindSchema.options;

const charFrontSchema = z.object({ char: z.string() });

export const cardFacesSchema = z.discriminatedUnion("unitKind", [
  z.object({
    unitKind: z.literal("kana"),
    front: charFrontSchema,
    back: z.object({ romaji: z.string(), mnemonic: z.string() }),
  }),
  z.object({
    unitKind: z.literal("kanji"),
    front: charFrontSchema,
    back: z.object({ meaning: z.string(), reading: z.string(), example_word: z.string() }),
  }),
  z.object({
    unitKind: z.literal("vocab"),
    front: z.object({ word: z.string() }),
    back: z.object({ reading: z.string(), meaning: z.string(), example_sentence: z.string() }),
  }),
  z.object({
    unitKind: z.literal("grammar"),
    front: z.object({ pattern: z.string() }),
    back: z.object({ meaning: z.string(), example: z.string() }),
  }),
]);
export type CardFaces = z.infer<typeof cardFacesSchema>;
export type CardFront = CardFaces["front"];
export type CardBack = CardFaces["back"];

export function parseCardFaces(unitKind: string, frontJson: string, backJson: string): CardFaces {
  const front: unknown = JSON.parse(frontJson);
  const back: unknown = JSON.parse(backJson);
  return cardFacesSchema.parse({ unitKind, front, back });
}
