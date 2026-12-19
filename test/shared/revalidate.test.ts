import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldRevalidate } from "../../src/shared/revalidate.ts";

const input = (over: Partial<Parameters<typeof shouldRevalidate>[0]> = {}) => ({
  restoredFromBfcache: false,
  wasHidden: false,
  ratingInFlight: false,
  answerRevealed: false,
  ...over,
});

describe("shouldRevalidate", () => {
  it("revalidates a tab restored from the back/forward cache", () => {
    assert.strictEqual(shouldRevalidate(input({ restoredFromBfcache: true })), true);
  });

  it("revalidates a tab that was hidden and came back", () => {
    assert.strictEqual(shouldRevalidate(input({ wasHidden: true })), true);
  });

  it("does nothing when the tab was never hidden", () => {
    assert.strictEqual(shouldRevalidate(input()), false);
  });

  it("never revalidates while a rating is in flight", () => {
    assert.strictEqual(
      shouldRevalidate(input({ restoredFromBfcache: true, ratingInFlight: true })),
      false,
    );
    assert.strictEqual(shouldRevalidate(input({ wasHidden: true, ratingInFlight: true })), false);
  });

  it("never revalidates a bfcache restore while the answer is revealed but unrated", () => {
    assert.strictEqual(
      shouldRevalidate(input({ restoredFromBfcache: true, answerRevealed: true })),
      false,
    );
  });

  it("never revalidates a visibility restore while the answer is revealed but unrated", () => {
    assert.strictEqual(shouldRevalidate(input({ wasHidden: true, answerRevealed: true })), false);
  });
});
