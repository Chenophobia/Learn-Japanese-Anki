import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileNameFor } from "../../../scripts/audio/hash.ts";

describe("fileNameFor", () => {
  it("is stable for the same inputs and ends in .m4a", () => {
    const a = fileNameFor("水", 2, 0.9, 0.3);
    const b = fileNameFor("水", 2, 0.9, 0.3);
    assert.equal(a, b);
    assert.ok(a.endsWith(".m4a"));
  });

  it("changes when any of the four inputs changes", () => {
    const base = fileNameFor("水", 2, 0.9, 0.3);
    assert.notEqual(base, fileNameFor("氷", 2, 0.9, 0.3));
    assert.notEqual(base, fileNameFor("水", 3, 0.9, 0.3));
    assert.notEqual(base, fileNameFor("水", 2, 0.85, 0.3));
    assert.notEqual(base, fileNameFor("水", 2, 0.9, 0.1));
  });
});
