import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { loadOverrides } from "../../../scripts/audio/overrides.ts";

function fileWith(content: string): string {
  const path = join(mkdtempSync(join(tmpdir(), "overrides-")), "overrides.json");
  writeFileSync(path, content);
  return path;
}

describe("loadOverrides", () => {
  it("returns no overrides when the file does not exist", () => {
    assert.deepEqual(loadOverrides(join(tmpdir(), "no-such-overrides.json")), {});
  });

  it("reads a well-formed file", () => {
    const path = fileWith(JSON.stringify({ ん: { text: "んん" }, は: { kana: "ワ" } }));
    assert.deepEqual(loadOverrides(path), { ん: { text: "んん" }, は: { kana: "ワ" } });
  });

  it("stops with a clear message when the file is not valid JSON", () => {
    const path = fileWith('{ "ん": { "text": "んん" }');
    assert.throws(() => loadOverrides(path), /overrides file .* is not valid JSON/);
  });

  it("stops when the file is not an object keyed by card text", () => {
    assert.throws(() => loadOverrides(fileWith("[]")), /must hold one JSON object/);
  });

  it("stops and names the entry when an override has the wrong shape", () => {
    const path = fileWith(JSON.stringify({ ん: "んん" }));
    assert.throws(() => loadOverrides(path), /bad entry for "ん"/);
  });
});
