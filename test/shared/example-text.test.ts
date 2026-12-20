import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { splitExample } from "../../src/shared/example-text.ts";

describe("splitExample", () => {
  it("splits the Japanese sentence from its bracketed English gloss", () => {
    assert.deepEqual(splitExample("毎朝七時に起きます。(I wake up at 7 every morning.)"), {
      japanese: "毎朝七時に起きます。",
      english: "I wake up at 7 every morning.",
    });
  });

  it("keeps an em dash inside the gloss intact", () => {
    assert.deepEqual(splitExample("日本 (にほん — Japan)"), {
      japanese: "日本",
      english: "にほん — Japan",
    });
  });

  it("returns a null english and the whole trimmed text when there is no gloss", () => {
    assert.deepEqual(splitExample(" 水を飲む。 "), { japanese: "水を飲む。", english: null });
  });
});
