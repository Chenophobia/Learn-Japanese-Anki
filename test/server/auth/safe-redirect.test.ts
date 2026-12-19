import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { safeNextPath } from "../../../src/server/auth/safe-redirect.ts";

describe("safeNextPath", () => {
  it("honours a plain same-origin path", () => {
    assert.strictEqual(safeNextPath("/stats"), "/stats");
  });

  it("honours a path with a query string and fragment", () => {
    assert.strictEqual(safeNextPath("/stats?range=30#top"), "/stats?range=30#top");
  });

  it("falls back to / for a missing next", () => {
    assert.strictEqual(safeNextPath(null), "/");
    assert.strictEqual(safeNextPath(undefined), "/");
    assert.strictEqual(safeNextPath(""), "/");
  });

  it("falls back to / for a protocol-relative URL", () => {
    assert.strictEqual(safeNextPath("//evil.com"), "/");
    assert.strictEqual(safeNextPath("//evil.com/phish"), "/");
  });

  it("falls back to / for a percent-encoded protocol-relative URL once decoded", () => {
    assert.strictEqual(safeNextPath("//evil.com"), "/");
  });

  it("falls back to / for a backslash-leading variant", () => {
    assert.strictEqual(safeNextPath("/\\evil.com"), "/");
  });

  it("falls back to / for a bare backslash-leading value with no leading slash", () => {
    assert.strictEqual(safeNextPath("\\\\evil.com"), "/");
  });

  it("falls back to / for an absolute URL", () => {
    assert.strictEqual(safeNextPath("https://evil.com"), "/");
  });

  it("falls back to / for a path that does not start with a slash", () => {
    assert.strictEqual(safeNextPath("evil.com"), "/");
  });

  it("falls back to / for a value containing a control character that a browser would strip", () => {
    assert.strictEqual(safeNextPath("/\t/evil.com"), "/");
    assert.strictEqual(safeNextPath("/\n/evil.com"), "/");
    assert.strictEqual(safeNextPath("/\r/evil.com"), "/");
    assert.strictEqual(safeNextPath("/stats\t/evil.com"), "/");
  });
});
