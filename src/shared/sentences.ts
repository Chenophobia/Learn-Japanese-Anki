import type { CardFaces } from "./cards.ts";
import { splitExample } from "./example-text.ts";
import { shuffle } from "./shuffle.ts";

const ALWAYS_BOUNDARY = ["を", "、"];
const CONDITIONAL_BOUNDARY = [
  "から",
  "まで",
  "より",
  "は",
  "が",
  "に",
  "で",
  "と",
  "も",
  "へ",
  "や",
  "の",
];
const KANJI_OR_KATAKANA = /[一-鿿゠-ヿ]/;

function matchBoundaryToken(
  text: string,
  index: number,
): { token: string; always: boolean } | null {
  for (const token of ALWAYS_BOUNDARY) {
    if (text.startsWith(token, index)) return { token, always: true };
  }
  for (const token of CONDITIONAL_BOUNDARY) {
    if (text.startsWith(token, index)) return { token, always: false };
  }
  return null;
}

export function splitSentenceTiles(sentence: string): string[] {
  const body = sentence.replace(/[。！？]+$/u, "");
  const tiles: string[] = [];
  let current = "";
  let index = 0;
  while (index < body.length) {
    const match = matchBoundaryToken(body, index);
    if (match) {
      current += match.token;
      index += match.token.length;
      const next = body.charAt(index);
      if (match.always || KANJI_OR_KATAKANA.test(next)) {
        tiles.push(current);
        current = "";
      }
      continue;
    }
    current += body.charAt(index);
    index += 1;
  }
  if (current !== "") tiles.push(current);
  return tiles;
}

function sentenceSource(faces: CardFaces): { japanese: string; english: string } | null {
  switch (faces.unitKind) {
    case "kana":
    case "kanji":
      return null;
    case "vocab": {
      const source = splitExample(faces.back.example_sentence);
      return source.english === null
        ? null
        : { japanese: source.japanese, english: source.english };
    }
    case "grammar": {
      const source = splitExample(faces.back.example);
      return source.english === null
        ? null
        : { japanese: source.japanese, english: source.english };
    }
    default: {
      const _exhaustive: never = faces;
      return _exhaustive;
    }
  }
}

export type SentenceItem<T extends CardFaces & { cardId: number }> = T & {
  japanese: string;
  english: string;
  tiles: string[];
};

export function sentencePool<T extends CardFaces & { cardId: number }>(
  allCards: readonly T[],
  candidateIds: readonly number[],
): SentenceItem<T>[] {
  const candidates = new Set(candidateIds);
  const items: SentenceItem<T>[] = [];
  for (const card of allCards) {
    if (!candidates.has(card.cardId)) continue;
    const source = sentenceSource(card);
    if (!source) continue;
    const tiles = splitSentenceTiles(source.japanese);
    if (tiles.length < 2) continue;
    items.push({ ...card, japanese: source.japanese, english: source.english, tiles });
  }
  return items;
}

export type SentenceTile = { id: number; text: string; fromAnswer: boolean };

export function buildSentenceTilePool<T extends CardFaces & { cardId: number }>(
  item: SentenceItem<T>,
  allItems: readonly SentenceItem<T>[],
  rng: () => number,
): SentenceTile[] {
  const answerTexts = new Set(item.tiles);
  const others = allItems.filter((other) => other.cardId !== item.cardId);
  const otherTiles = others
    .flatMap((other) => other.tiles)
    .filter((text) => !answerTexts.has(text));
  const mixedCount = Math.min(2, others.length);
  const mixedIn = shuffle(otherTiles, rng).slice(0, mixedCount);

  const tiles = [
    ...item.tiles.map((text) => ({ text, fromAnswer: true })),
    ...mixedIn.map((text) => ({ text, fromAnswer: false })),
  ];
  return shuffle(tiles, rng).map((tile, id) => ({ id, ...tile }));
}

export function sentenceAnswerCorrect(
  tiles: readonly SentenceTile[],
  placedIds: readonly number[],
  correctTiles: readonly string[],
): boolean {
  const textById = new Map(tiles.map((tile) => [tile.id, tile.text]));
  const placed = placedIds.map((id) => textById.get(id) ?? "");
  return placed.join("") === correctTiles.join("");
}
