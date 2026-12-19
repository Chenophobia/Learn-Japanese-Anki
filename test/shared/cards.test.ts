import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCardFaces } from "../../src/shared/cards.ts";

describe("parseCardFaces", () => {
  it("round-trips a kana card", () => {
    const { front, back } = parseCardFaces(
      "kana",
      JSON.stringify({ char: "あ" }),
      JSON.stringify({ romaji: "a", mnemonic: "An apple." }),
    );
    assert.deepStrictEqual(front, { char: "あ" });
    assert.deepStrictEqual(back, { romaji: "a", mnemonic: "An apple." });
  });

  it("round-trips a vocab card", () => {
    const { front, back } = parseCardFaces(
      "vocab",
      JSON.stringify({ word: "水" }),
      JSON.stringify({ reading: "みず", meaning: "water", example_sentence: "水を飲む。" }),
    );
    assert.deepStrictEqual(front, { word: "水" });
    assert.deepStrictEqual(back, {
      reading: "みず",
      meaning: "water",
      example_sentence: "水を飲む。",
    });
  });

  it("throws on malformed JSON rather than returning junk", () => {
    assert.throws(() => parseCardFaces("kana", "{not json", "{}"));
    assert.throws(() => parseCardFaces("kana", "{}", "nope"));
  });

  it("throws when the faces do not match the unit kind", () => {
    const kanaFront = JSON.stringify({ char: "あ" });
    const kanaBack = JSON.stringify({ romaji: "a", mnemonic: "An apple." });
    assert.throws(() => parseCardFaces("vocab", kanaFront, kanaBack));
    assert.throws(() => parseCardFaces("kana", kanaFront, JSON.stringify({ romaji: "a" })));
    assert.throws(() => parseCardFaces("song", kanaFront, kanaBack));
  });
});
