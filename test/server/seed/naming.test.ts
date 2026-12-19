import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { at } from "../../../src/server/db/rows.ts";
import { curriculum } from "../../../src/server/seed/index.ts";

const chapterTitles = curriculum.map((c) => c.title);
const unitTitles = curriculum.flatMap((c) => c.units.map((u) => u.title));
const allTitles = [...chapterTitles, ...unitTitles];

describe("curriculum naming scheme", () => {
  it("numbers nothing positionally", () => {
    const numbered = allTitles.filter((t) => /\b(set|unit|week|part|chapter|lesson)\s*\d/i.test(t));
    assert.deepStrictEqual(numbered, []);
  });

  it("uses a spaced em dash for glosses, never a colon", () => {
    assert.deepStrictEqual(
      allTitles.filter((t) => t.includes(":")),
      [],
    );

    assert.deepStrictEqual(
      allTitles.filter((t) => /\S—|—\S/.test(t)),
      [],
    );
  });

  it('uses "&" rather than "and"', () => {
    assert.deepStrictEqual(
      allTitles.filter((t) => /\band\b/i.test(t)),
      [],
    );
  });

  it("is written in English, with no CJK characters", () => {
    const CJK = /[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/;
    assert.deepStrictEqual(
      allTitles.filter((t) => CJK.test(t)),
      [],
    );
  });

  it("titles chapters in Title Case and units in sentence case", () => {
    const isSentenceCase = (title: string) =>
      title
        .split(/[\s—/,]+/)
        .slice(1)
        .filter(Boolean)
        .every((word) => !/^[A-Z][a-z]+$/.test(word));

    assert.deepStrictEqual(
      unitTitles.filter((t) => !isSentenceCase(t)),
      [],
    );

    const MINOR = new Set(["a", "an", "the", "and", "or", "of", "to", "in", "for", "&"]);
    const isTitleCase = (title: string) =>
      title
        .split(/[\s,]+/)
        .filter(Boolean)
        .every((word, i) => i === 0 || MINOR.has(word.toLowerCase()) || /^[A-Z0-9]/.test(word));

    assert.deepStrictEqual(
      chapterTitles.filter((t) => !isTitleCase(t)),
      [],
    );
  });

  it("never prefixes a unit with its own track or chapter name", () => {
    const TRACKS = ["kana", "hiragana", "katakana", "kanji", "vocab", "vocabulary", "grammar"];

    const offenders = curriculum.flatMap((chapter) =>
      chapter.units
        .filter((unit) => {
          const lower = unit.title.toLowerCase();
          const first = lower.split(/[\s—:,]+/)[0] ?? "";
          return TRACKS.includes(first) || lower.startsWith(`${chapter.title.toLowerCase()} `);
        })
        .map((unit) => `${chapter.title} / ${unit.title}`),
    );

    assert.deepStrictEqual(offenders, []);
  });

  it("gives the Hiragana and Katakana chapters parallel unit names", () => {
    const hiragana = at(curriculum, 0);
    const katakana = at(curriculum, 1);
    const h = hiragana.units.map((u) => u.title);
    const k = katakana.units.map((u) => u.title);

    assert.strictEqual(h.length, k.length);
    assert.deepStrictEqual(h.slice(0, 3), k.slice(0, 3));
    assert.match(String(h.at(-1)), /^First /);
    assert.match(String(k.at(-1)), /^First /);
  });

  it("has no leading, trailing, or doubled whitespace", () => {
    assert.deepStrictEqual(
      allTitles.filter((t) => t !== t.trim() || /\s\s/.test(t)),
      [],
    );
  });
});
