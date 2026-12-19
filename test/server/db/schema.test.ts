import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { first } from "../../../src/server/db/rows.ts";
import { cards, chapters, units } from "../../../src/server/db/schema.ts";
import { createTestDb } from "../../support/test-db.ts";

describe("createTestDb", () => {
  it("creates a migrated in-memory database", () => {
    const db = createTestDb();
    const chapter = first(
      db.insert(chapters).values({ order: 1, title: "Hiragana", kind: "kana" }).returning().all(),
    );
    const unit = first(
      db
        .insert(units)
        .values({
          chapterId: chapter.id,
          order: 1,
          title: "Base 46",
          kind: "kana",
          dailyCap: 15,
        })
        .returning()
        .all(),
    );
    db.insert(cards)
      .values({
        unitId: unit.id,
        order: 1,
        frontJson: '{"char":"あ"}',
        backJson: '{"romaji":"a","mnemonic":"an apple"}',
      })
      .run();

    assert.strictEqual(db.select().from(cards).all().length, 1);
  });
});
