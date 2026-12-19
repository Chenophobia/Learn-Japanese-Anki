import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { kanaMatches, normalizeKana } from "../../../scripts/audio/kana.ts";

describe("normalizeKana", () => {
  it("strips VOICEVOX accent and pause marks", () => {
    assert.equal(normalizeKana("オ'キ/ル"), "おきる");
  });

  it("folds katakana to hiragana with no long vowel", () => {
    assert.equal(normalizeKana("ミズ"), "みず");
    assert.equal(normalizeKana("みず"), "みず");
  });

  it("folds a long-o spelled おう against one spelled with ー", () => {
    assert.equal(normalizeKana("こうこう"), normalizeKana("コーコー"));
    assert.equal(normalizeKana("こうこう"), "ここ");
  });

  it("folds a long-e spelled えい against one spelled with ー", () => {
    assert.equal(normalizeKana("せんせい"), normalizeKana("センセー"));
  });

  it("folds a repeated vowel おお and a trailing ー", () => {
    assert.equal(normalizeKana("おおきい"), normalizeKana("オーキー"));
  });
});

describe("kanaMatches", () => {
  it("matches hiragana and katakana of the same word", () => {
    assert.ok(kanaMatches("みず", "ミズ"));
  });

  it("matches a long vowel written both ways", () => {
    assert.ok(kanaMatches("こうこう", "コーコー"));
    assert.ok(kanaMatches("せんせい", "センセー"));
  });

  it("does not match genuinely different readings", () => {
    assert.ok(!kanaMatches("みず", "みそ"));
    assert.ok(!kanaMatches("おきる", "おきます"));
  });
});
