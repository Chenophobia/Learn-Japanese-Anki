import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { easeOutCubic, motionDuration } from "../../src/shared/motion.ts";

describe("motionDuration", () => {
  it("passes the duration through when motion is welcome", () => {
    assert.strictEqual(motionDuration(250, false), 250);
  });

  it("collapses to zero under reduced motion", () => {
    assert.strictEqual(motionDuration(250, true), 0);
  });

  it("collapses every duration, including long ones", () => {
    assert.strictEqual(motionDuration(2000, true), 0);
  });
});

describe("easeOutCubic", () => {
  it("starts at 0 and ends at 1", () => {
    assert.strictEqual(easeOutCubic(0), 0);
    assert.strictEqual(easeOutCubic(1), 1);
  });

  it("decelerates: later progress gains less than earlier progress", () => {
    const firstHalf = easeOutCubic(0.5) - easeOutCubic(0);
    const secondHalf = easeOutCubic(1) - easeOutCubic(0.5);
    assert.ok(firstHalf > secondHalf);
  });
});
