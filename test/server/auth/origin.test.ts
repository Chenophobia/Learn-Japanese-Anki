import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { originAllowed } from "../../../src/server/auth/origin.ts";

describe("originAllowed", () => {
  it("accepts a matching origin and host", () => {
    assert.strictEqual(originAllowed("http://127.0.0.1:3001", "127.0.0.1:3001"), true);
  });

  it("ignores scheme, so a tunnel seeing plain HTTP still matches", () => {
    assert.strictEqual(originAllowed("https://learn.example.com", "learn.example.com"), true);
  });

  it("rejects a mismatched host", () => {
    assert.strictEqual(originAllowed("https://evil.example", "learn.example.com"), false);
  });

  it("rejects a missing origin header", () => {
    assert.strictEqual(originAllowed(undefined, "learn.example.com"), false);
  });

  it("rejects a missing host header", () => {
    assert.strictEqual(originAllowed("https://learn.example.com", undefined), false);
  });

  it("rejects an unparsable origin", () => {
    assert.strictEqual(originAllowed("not-a-url", "learn.example.com"), false);
  });
});
