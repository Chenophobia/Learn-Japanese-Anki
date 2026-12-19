import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { recordingText, recordingUrl } from "../../src/shared/card-audio.ts";

describe("recordingText", () => {
  it("is the character for a kana card", () => {
    assert.equal(
      recordingText({
        unitKind: "kana",
        front: { char: "あ" },
        back: { romaji: "a", mnemonic: "An apple." },
      }),
      "あ",
    );
  });

  it("is the word for a vocab card", () => {
    assert.equal(
      recordingText({
        unitKind: "vocab",
        front: { word: "水" },
        back: { reading: "みず", meaning: "water", example_sentence: "水を飲む。" },
      }),
      "水",
    );
  });

  it("is the example word without its reading and meaning for a kanji card", () => {
    assert.equal(
      recordingText({
        unitKind: "kanji",
        front: { char: "日" },
        back: { meaning: "day, sun", reading: "にち / ひ", example_word: "日本 (にほん — Japan)" },
      }),
      "日本",
    );
  });

  it("is the Japanese sentence without the bracketed English for a grammar card", () => {
    assert.equal(
      recordingText({
        unitKind: "grammar",
        front: { pattern: "〜てから" },
        back: {
          meaning: "after doing (then …)",
          example: "食べてから歯を磨きます。(After eating, I brush my teeth.)",
        },
      }),
      "食べてから歯を磨きます。",
    );
  });
});

describe("recordingUrl", () => {
  it("builds an /audio/ url when the manifest has a matching file", () => {
    const manifest = { voice: "Zundamon", recordings: { あ: "abc123.m4a" } };
    assert.equal(recordingUrl(manifest, "あ"), "/audio/abc123.m4a");
  });

  it("returns null when the manifest has no matching file", () => {
    const manifest = { voice: "Zundamon", recordings: {} };
    assert.equal(recordingUrl(manifest, "あ"), null);
  });
});
