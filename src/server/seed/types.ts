import type { CardBack, CardFront, UnitKind } from "../../shared/cards.ts";

export type SeedCard = { front: CardFront; back: CardBack };

export type SeedUnit = {
  title: string;
  kind: UnitKind;
  dailyCap: number;
  cards: SeedCard[];
};

export type ChapterKind = "kana" | "kanji" | "vocab" | "grammar";

export type SeedChapter = {
  title: string;
  kind: ChapterKind;
  units: SeedUnit[];
};
