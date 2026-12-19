import type { Db } from "../db/connect.ts";
import { first } from "../db/rows.ts";
import { cards, chapters, units } from "../db/schema.ts";
import { curriculum } from "./index.ts";

export function seedIfEmpty(database: Db): void {
  database.transaction(
    (tx) => {
      const existing = tx.select({ id: chapters.id }).from(chapters).limit(1).all();
      if (existing.length > 0) return;

      curriculum.forEach((chapter, chapterIndex) => {
        const insertedChapter = first(
          tx
            .insert(chapters)
            .values({ order: chapterIndex + 1, title: chapter.title, kind: chapter.kind })
            .returning()
            .all(),
        );

        chapter.units.forEach((unit, unitIndex) => {
          const insertedUnit = first(
            tx
              .insert(units)
              .values({
                chapterId: insertedChapter.id,
                order: unitIndex + 1,
                title: unit.title,
                kind: unit.kind,
                dailyCap: unit.dailyCap,
              })
              .returning()
              .all(),
          );

          const rows = unit.cards.map((card, cardIndex) => ({
            unitId: insertedUnit.id,
            order: cardIndex + 1,
            frontJson: JSON.stringify(card.front),
            backJson: JSON.stringify(card.back),
          }));
          tx.insert(cards).values(rows).run();
        });
      });
    },
    { behavior: "immediate" },
  );
}
