import type { PracticeChapter } from "./api.ts";
import { type UnitKind, unitKindSchema } from "./cards.ts";

export function learnedTopicIds(chapters: PracticeChapter[]): number[] {
  return chapters.flatMap((chapter) => chapter.topics.map((topic) => topic.id));
}

export function topicIdsOfKind(chapters: PracticeChapter[], kind: UnitKind): number[] {
  return chapters.flatMap((chapter) =>
    chapter.topics.filter((topic) => topic.kind === kind).map((topic) => topic.id),
  );
}

export function encodeTopicSelection(ids: readonly number[]): string {
  return [...new Set(ids)].sort((a, b) => a - b).join(",");
}

export function parseTopicSelection(raw: string): number[] {
  const ids: number[] = [];
  for (const part of raw.split(",")) {
    const value = Number(part);
    if (part.trim() !== "" && Number.isInteger(value)) ids.push(value);
  }
  return ids;
}

export function resolveTopicSelection(
  params: URLSearchParams,
  chapters: PracticeChapter[],
  storedIds: readonly number[],
): number[] {
  const learned = learnedTopicIds(chapters);
  const learnedSet = new Set(learned);

  const topicsParam = params.get("topics");
  if (topicsParam !== null) {
    const fromParam = parseTopicSelection(topicsParam).filter((id) => learnedSet.has(id));
    if (fromParam.length > 0) return fromParam;
    return learned;
  }

  const kindParam = unitKindSchema.safeParse(params.get("kind"));
  if (kindParam.success) {
    const fromKind = topicIdsOfKind(chapters, kindParam.data);
    if (fromKind.length > 0) return fromKind;
  }

  const fromStored = storedIds.filter((id) => learnedSet.has(id));
  if (fromStored.length > 0) return fromStored;

  return learned;
}

export function selectedCardIds<T extends { cardId: number; topicId: number }>(
  cards: readonly T[],
  topicIds: readonly number[],
): number[] {
  const wanted = new Set(topicIds);
  return cards.filter((card) => wanted.has(card.topicId)).map((card) => card.cardId);
}

const WEAK_SPOT_CAP = 20;

export function cardsInPlay<
  T extends { cardId: number; topicId: number; missCount: number; lastMissedAt: string | null },
>(cards: readonly T[], topicIds: readonly number[], weakSpotsOn: boolean): number[] {
  const topicCardIds = selectedCardIds(cards, topicIds);
  if (!weakSpotsOn) return topicCardIds;

  const inTopics = new Set(topicCardIds);
  return cards
    .filter((card) => inTopics.has(card.cardId) && card.missCount > 0)
    .sort(
      (a, b) =>
        b.missCount - a.missCount || (b.lastMissedAt ?? "").localeCompare(a.lastMissedAt ?? ""),
    )
    .slice(0, WEAK_SPOT_CAP)
    .map((card) => card.cardId);
}
