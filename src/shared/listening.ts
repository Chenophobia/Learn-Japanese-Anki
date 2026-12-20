import { type AudioManifest, recordingText, recordingUrl } from "./card-audio.ts";
import type { CardFaces } from "./cards.ts";
import { shuffle } from "./shuffle.ts";

function parenthetical(text: string): string | null {
  const open = text.indexOf("(");
  const close = text.lastIndexOf(")");
  if (open === -1 || close === -1 || close <= open) return null;
  return text.slice(open + 1, close).trim();
}

export function englishAnswer(faces: CardFaces): string {
  switch (faces.unitKind) {
    case "kana":
      return faces.back.romaji;
    case "vocab":
      return faces.back.meaning;
    case "kanji": {
      const inside = parenthetical(faces.back.example_word);
      if (inside === null) return "";
      const dash = inside.indexOf("—");
      return dash === -1 ? inside : inside.slice(dash + 1).trim();
    }
    case "grammar":
      return parenthetical(faces.back.example) ?? "";
    default: {
      const _exhaustive: never = faces;
      return _exhaustive;
    }
  }
}

function distinctAnswersByKind(
  allCards: readonly CardFaces[],
): Map<CardFaces["unitKind"], Set<string>> {
  const byKind = new Map<CardFaces["unitKind"], Set<string>>();
  for (const card of allCards) {
    let answers = byKind.get(card.unitKind);
    if (!answers) {
      answers = new Set();
      byKind.set(card.unitKind, answers);
    }
    answers.add(englishAnswer(card));
  }
  return byKind;
}

export function listeningPool<T extends CardFaces & { cardId: number }>(
  allCards: readonly T[],
  manifest: AudioManifest,
  candidateIds: readonly number[],
): number[] {
  const answersByKind = distinctAnswersByKind(allCards);
  const candidates = new Set(candidateIds);
  return allCards
    .filter((card) => {
      if (!candidates.has(card.cardId)) return false;
      const answers = answersByKind.get(card.unitKind);
      if (!answers || answers.size < 4) return false;
      return recordingUrl(manifest, recordingText(card)) !== null;
    })
    .map((card) => card.cardId);
}

export type ListeningChoice = { text: string; correct: boolean };

export function buildListeningChoices<T extends CardFaces>(
  item: T,
  allCards: readonly T[],
  rng: () => number,
): ListeningChoice[] {
  const right = englishAnswer(item);
  const wrongPool = new Set<string>();
  for (const card of allCards) {
    if (card.unitKind !== item.unitKind) continue;
    const text = englishAnswer(card);
    if (text !== right) wrongPool.add(text);
  }
  const wrong = shuffle([...wrongPool], rng).slice(0, 3);
  const choices: ListeningChoice[] = [
    { text: right, correct: true },
    ...wrong.map((text) => ({ text, correct: false })),
  ];
  return shuffle(choices, rng);
}
