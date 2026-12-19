import type { SeedCard, SeedChapter } from "./types.ts";

export const kana = (char: string, romaji: string, mnemonic: string): SeedCard => ({
  front: { char },
  back: { romaji, mnemonic },
});

export const word = (
  text: string,
  reading: string,
  meaning: string,
  example_sentence: string,
): SeedCard => ({
  front: { word: text },
  back: { reading, meaning, example_sentence },
});

type KanaSets = {
  base: SeedCard[];
  dakuten: SeedCard[];
  youon: SeedCard[];
  extra: { title: string; cards: SeedCard[] };
  words: { title: string; cards: SeedCard[] };
};

export function kanaChapter(title: string, sets: KanaSets): SeedChapter {
  return {
    title,
    kind: "kana",
    units: [
      { title: "Base 46", kind: "kana", dailyCap: 15, cards: sets.base },
      { title: "Dakuten & handakuten", kind: "kana", dailyCap: 15, cards: sets.dakuten },
      { title: "Combination kana", kind: "kana", dailyCap: 15, cards: sets.youon },
      { title: sets.extra.title, kind: "kana", dailyCap: 15, cards: sets.extra.cards },
      { title: sets.words.title, kind: "vocab", dailyCap: 8, cards: sets.words.cards },
    ],
  };
}
