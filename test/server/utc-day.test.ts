import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { utcDayStart } from "../../src/server/utc-day.ts";

describe("utcDayStart", () => {
  it("truncates to midnight UTC", () => {
    assert.strictEqual(
      utcDayStart(new Date("2026-03-10T09:15:30.123Z")).toISOString(),
      "2026-03-10T00:00:00.000Z",
    );
  });

  it("is a fixed point at exactly midnight", () => {
    assert.strictEqual(
      utcDayStart(new Date("2026-03-10T00:00:00.000Z")).toISOString(),
      "2026-03-10T00:00:00.000Z",
    );
  });

  it("keeps 23:59:59.999 on the same day", () => {
    assert.strictEqual(
      utcDayStart(new Date("2026-03-10T23:59:59.999Z")).toISOString(),
      "2026-03-10T00:00:00.000Z",
    );
  });

  it("shifts forward across a month boundary", () => {
    assert.strictEqual(
      utcDayStart(new Date("2026-01-31T12:00:00.000Z"), 1).toISOString(),
      "2026-02-01T00:00:00.000Z",
    );
  });

  it("shifts backward across a year boundary", () => {
    assert.strictEqual(
      utcDayStart(new Date("2026-01-01T05:00:00.000Z"), -1).toISOString(),
      "2025-12-31T00:00:00.000Z",
    );
  });

  it("handles leap-day arithmetic", () => {
    assert.strictEqual(
      utcDayStart(new Date("2028-02-28T22:00:00.000Z"), 1).toISOString(),
      "2028-02-29T00:00:00.000Z",
    );
  });
});
