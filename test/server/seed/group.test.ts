import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { at, first } from "../../../src/server/db/rows.ts";
import { groupIntoChapters } from "../../../src/server/seed/group.ts";
import type { SeedUnit } from "../../../src/server/seed/types.ts";

const unit = (title: string): SeedUnit => ({
  title,
  kind: "vocab",
  dailyCap: 8,
  cards: [{ front: { word: title }, back: { reading: "r", meaning: "m", example_sentence: "e" } }],
});

describe("groupIntoChapters", () => {
  it("places each named unit in its chapter, in the order named", () => {
    const chapters = groupIntoChapters(
      [unit("a"), unit("b"), unit("c")],
      [
        { title: "First", kind: "vocab", unitTitles: ["c", "a"] },
        { title: "Second", kind: "vocab", unitTitles: ["b"] },
      ],
    );

    assert.deepStrictEqual(
      chapters.map((c) => c.title),
      ["First", "Second"],
    );
    assert.deepStrictEqual(
      at(chapters, 0).units.map((u) => u.title),
      ["c", "a"],
    );
    assert.deepStrictEqual(
      at(chapters, 1).units.map((u) => u.title),
      ["b"],
    );
  });

  it("carries the unit object through unchanged, not a copy", () => {
    const a = unit("a");
    const chapter = first(
      groupIntoChapters([a], [{ title: "C", kind: "vocab", unitTitles: ["a"] }]),
    );
    assert.strictEqual(at(chapter.units, 0), a);
  });

  it("throws when a chapter names a unit that does not exist", () => {
    assert.throws(
      () => groupIntoChapters([unit("a")], [{ title: "C", kind: "vocab", unitTitles: ["typo"] }]),
      /no unit titled "typo"/,
    );
  });

  it("throws when a unit is left out of every chapter", () => {
    assert.throws(
      () =>
        groupIntoChapters(
          [unit("a"), unit("orphan")],
          [{ title: "C", kind: "vocab", unitTitles: ["a"] }],
        ),
      /left out of every chapter: orphan/,
    );
  });

  it("throws when a unit is claimed by two chapters", () => {
    assert.throws(
      () =>
        groupIntoChapters(
          [unit("a")],
          [
            { title: "C1", kind: "vocab", unitTitles: ["a"] },
            { title: "C2", kind: "vocab", unitTitles: ["a"] },
          ],
        ),
      /used twice/,
    );
  });

  it("throws when the pool itself has duplicate titles, since titles are the key", () => {
    assert.throws(
      () =>
        groupIntoChapters(
          [unit("a"), unit("a")],
          [{ title: "C", kind: "vocab", unitTitles: ["a"] }],
        ),
      /duplicate unit titles/,
    );
  });
});
