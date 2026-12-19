import { and, eq, sql } from "drizzle-orm";
import {
  type PracticeKind,
  practiceKindSchema,
  type UnitKind,
  unitKindSchema,
} from "../shared/cards.ts";
import type { Db } from "./db/connect.ts";
import { cards, units, userCards } from "./db/schema.ts";

export function parsePracticeKind(raw: string | null): PracticeKind {
  const parsed = practiceKindSchema.safeParse(raw);
  return parsed.success ? parsed.data : "all";
}

type PracticeCard = {
  cardId: number;
  unitKind: string;
  frontJson: string;
  backJson: string;
};

export function practiceCards(db: Db, userId: number, kind: PracticeKind): PracticeCard[] {
  const conditions = [eq(userCards.userId, userId)];
  if (kind !== "all") conditions.push(eq(units.kind, kind));

  return db
    .select({
      cardId: cards.id,
      unitKind: units.kind,
      frontJson: cards.frontJson,
      backJson: cards.backJson,
    })
    .from(userCards)
    .innerJoin(cards, eq(cards.id, userCards.cardId))
    .innerJoin(units, eq(units.id, cards.unitId))
    .where(and(...conditions))
    .orderBy(cards.id)
    .all();
}

export function practiceCounts(db: Db, userId: number): Record<UnitKind, number> {
  const rows = db
    .select({ kind: units.kind, n: sql<number>`count(*)` })
    .from(userCards)
    .innerJoin(cards, eq(cards.id, userCards.cardId))
    .innerJoin(units, eq(units.id, cards.unitId))
    .where(eq(userCards.userId, userId))
    .groupBy(units.kind)
    .all();

  const counts: Record<UnitKind, number> = { kana: 0, kanji: 0, vocab: 0, grammar: 0 };
  for (const row of rows) counts[unitKindSchema.parse(row.kind)] = row.n;
  return counts;
}
