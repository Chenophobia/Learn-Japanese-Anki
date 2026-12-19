import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { kanjiUnits } from "../../src/server/seed/kanji.ts";
import type { SeedUnit } from "../../src/server/seed/types.ts";
import { vocabUnits } from "../../src/server/seed/vocab.ts";
import { toRomaji } from "../../src/shared/romaji.ts";

describe("toRomaji", () => {
  it("writes the base Hepburn consonants the way a learner types them", () => {
    assert.equal(toRomaji("し"), "shi");
    assert.equal(toRomaji("ち"), "chi");
    assert.equal(toRomaji("つ"), "tsu");
    assert.equal(toRomaji("ふ"), "fu");
    assert.equal(toRomaji("じ"), "ji");
    assert.equal(toRomaji("を"), "o");
    assert.equal(toRomaji("ん"), "n");
  });

  it("combines small ゃ ゅ ょ into one mora", () => {
    assert.equal(toRomaji("きょう"), "kyou");
    assert.equal(toRomaji("しゃ"), "sha");
    assert.equal(toRomaji("ちゅ"), "chu");
    assert.equal(toRomaji("じょ"), "jo");
  });

  it("doubles the next consonant for small っ, using t before a ch- mora", () => {
    assert.equal(toRomaji("きって"), "kitte");
    assert.equal(toRomaji("まっちゃ"), "matcha");
  });

  it("writes long vowels as spelled, with ー repeating the vowel before it", () => {
    assert.equal(toRomaji("とうきょう"), "toukyou");
    assert.equal(toRomaji("おおきい"), "ookii");
    assert.equal(toRomaji("コーヒー"), "koohii");
  });

  it("writes ん before a vowel or y as n'", () => {
    assert.equal(toRomaji("きんえん"), "kin'en");
  });

  it("reads katakana the same as hiragana", () => {
    assert.equal(toRomaji("パン"), "pan");
    assert.equal(toRomaji("デパート"), "depaato");
    assert.equal(toRomaji("コーヒー"), toRomaji("こーひー"));
  });

  it("passes anything that is not kana through unchanged", () => {
    assert.equal(toRomaji("にち / ひ"), "nichi / hi");
    assert.equal(toRomaji("たべる"), "taberu");
    assert.ok(toRomaji("〜ない").includes("〜"));
    assert.equal(toRomaji("〜ない"), "〜nai");
    assert.equal(toRomaji("ひとつ/ふたつ/みっつ"), "hitotsu/futatsu/mittsu");
  });

  it("never drops a character or emits undefined for a stray kanji in a reading", () => {
    assert.equal(toRomaji("日ひ"), "日hi");
    assert.ok(!toRomaji("日ひ").includes("undefined"));
  });

  it("resolves a dangling sokuon so no kana survives, as the seed stems need", () => {
    assert.equal(toRomaji("むっ"), "mu");
    assert.equal(toRomaji("やっ"), "ya");
    assert.equal(toRomaji("ろく / むっ"), "roku / mu");
  });
});

function seedReadings(units: SeedUnit[]): string[] {
  const out: string[] = [];
  for (const unit of units) {
    for (const card of unit.cards) {
      const back = card.back;
      if ("reading" in back) out.push(back.reading);
    }
  }
  return out;
}

const KANA = /[ぁ-ゖァ-ー]/;

describe("toRomaji over the real seed", () => {
  const readings = [...seedReadings(kanjiUnits), ...seedReadings(vocabUnits)];

  it("has readings to sweep", () => {
    assert.ok(readings.length > 0);
  });

  for (const reading of readings) {
    it(`romanizes ${reading} with no leftover kana`, () => {
      const romaji = toRomaji(reading);
      assert.notEqual(romaji, "", `empty romaji for reading "${reading}"`);
      assert.doesNotMatch(romaji, KANA, `leftover kana in "${romaji}" from reading "${reading}"`);
    });
  }
});
