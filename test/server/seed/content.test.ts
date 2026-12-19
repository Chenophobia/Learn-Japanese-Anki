import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { at } from "../../../src/server/db/rows.ts";
import { curriculum } from "../../../src/server/seed/index.ts";
import type { SeedUnit } from "../../../src/server/seed/types.ts";
import { cardFacesSchema } from "../../../src/shared/cards.ts";

const allUnits = (): SeedUnit[] => curriculum.flatMap((c) => c.units);

describe("curriculum", () => {
  it("has eleven chapters in track order", () => {
    assert.deepStrictEqual(
      curriculum.map((c) => c.title),
      [
        "Hiragana",
        "Katakana",
        "Basic Kanji",
        "Everyday Life",
        "People, Places & Work",
        "Describing & Feeling",
        "Toward N4",
        "Linking Actions",
        "Intention & Attempt",
        "Thoughts, Guessing & Conditions",
        "Advanced Verb Forms",
      ],
    );
  });

  it("groups chapters into four contiguous tracks", () => {
    const kinds = curriculum.map((c) => c.kind);
    assert.deepStrictEqual(kinds, [
      "kana",
      "kana",
      "kanji",
      "vocab",
      "vocab",
      "vocab",
      "vocab",
      "grammar",
      "grammar",
      "grammar",
      "grammar",
    ]);

    const headings = kinds.filter((kind, i) => kind !== kinds[i - 1]);
    assert.deepStrictEqual(headings, ["kana", "kanji", "vocab", "grammar"]);
  });

  it("keeps all 50 units, and regroups the 40 non-kana ones without loss", () => {
    assert.strictEqual(allUnits().length, 50);

    const regrouped = curriculum
      .filter((c) => c.kind !== "kana")
      .flatMap((c) => c.units.map((u) => u.title));
    assert.strictEqual(regrouped.length, 40);
    assert.strictEqual(new Set(regrouped).size, 40);
  });

  it("keeps all 667 cards", () => {
    const total = allUnits().reduce((sum, u) => sum + u.cards.length, 0);
    assert.strictEqual(total, 667);
  });

  it("keeps the four kanji units together in Basic Kanji, 20 cards each", () => {
    const kanji = curriculum.find((c) => c.title === "Basic Kanji");
    assert.ok(kanji);
    assert.strictEqual(kanji.units.length, 4);
    assert.strictEqual(
      kanji.units.every((u) => u.kind === "kanji"),
      true,
    );
    assert.strictEqual(
      kanji.units.every((u) => u.cards.length === 20),
      true,
    );
    assert.strictEqual(
      kanji.units.every((u) => u.dailyCap === 3),
      true,
    );
  });

  it("spreads the 19 vocab units across four chapters, all capped at 8/day", () => {
    const chapters = curriculum.filter((c) => c.kind === "vocab");
    assert.deepStrictEqual(
      chapters.map((c) => c.units.length),
      [5, 6, 3, 5],
    );

    const units = chapters.flatMap((c) => c.units);
    assert.strictEqual(units.length, 19);
    assert.strictEqual(
      units.every((u) => u.kind === "vocab"),
      true,
    );
    assert.strictEqual(
      units.every((u) => u.dailyCap === 8),
      true,
    );
  });

  it("spreads the 17 grammar units across four chapters", () => {
    const chapters = curriculum.filter((c) => c.kind === "grammar");
    assert.deepStrictEqual(
      chapters.map((c) => c.units.length),
      [4, 3, 6, 4],
    );

    const units = chapters.flatMap((c) => c.units);
    assert.strictEqual(units.length, 17);
    assert.strictEqual(
      units.every((u) => u.kind === "grammar"),
      true,
    );
  });

  it("leaves the two kana chapters untouched, vocab unit and all", () => {
    const hiragana = at(curriculum, 0);
    const katakana = at(curriculum, 1);
    assert.deepStrictEqual(
      hiragana.units.map((u) => u.title),
      ["Base 46", "Dakuten & handakuten", "Combination kana", "Special marks", "First verbs"],
    );
    assert.deepStrictEqual(
      katakana.units.map((u) => u.title),
      ["Base 46", "Dakuten & handakuten", "Combination kana", "Extended sounds", "First loanwords"],
    );

    assert.strictEqual(at(hiragana.units, hiragana.units.length - 1).kind, "vocab");
    assert.strictEqual(hiragana.kind, "kana");
  });

  it("every card has non-empty front and back fields", () => {
    for (const unit of allUnits()) {
      assert.ok(unit.cards.length > 0);
      for (const card of unit.cards) {
        for (const value of [...Object.values(card.front), ...Object.values(card.back)]) {
          assert.notStrictEqual(String(value).trim(), "");
        }
      }
    }
  });

  it("has no duplicate card fronts across the whole curriculum", () => {
    const fronts = allUnits().flatMap((u) => u.cards.map((c) => JSON.stringify(c.front)));
    const dupes = fronts.filter((f, i) => fronts.indexOf(f) !== i);
    assert.deepStrictEqual(dupes, []);
  });

  it("gives every card the faces its unit kind requires", () => {
    const mismatched = allUnits().flatMap((unit) =>
      unit.cards
        .filter((card) => !cardFacesSchema.safeParse({ unitKind: unit.kind, ...card }).success)
        .map((card) => `${unit.title}: ${JSON.stringify(card.front)}`),
    );
    assert.deepStrictEqual(mismatched, []);
  });
});
