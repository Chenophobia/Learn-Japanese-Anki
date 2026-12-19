import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  deferPracticeCard,
  nextPracticeCard,
  type PracticeDeckState,
  startPracticeDeck,
} from "../../src/shared/practice-deck.ts";

function fixedRng(values: readonly number[]): () => number {
  let i = 0;
  return () => {
    const value = values[i % values.length];
    i++;
    return value ?? 0;
  };
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("practice deck ordering", () => {
  it("starts with a shuffled permutation of every card", () => {
    const state = startPracticeDeck([10, 20, 30], fixedRng([0, 0, 0]));
    assert.deepEqual([state.currentId, ...state.queue].sort(), [10, 20, 30]);
  });

  it("shows every card once before any repeats, across many cycles", () => {
    const cardIds = [1, 2, 3, 4, 5];
    const rng = mulberry32(42);
    let state = startPracticeDeck(cardIds, rng);
    const seen = [state.currentId];
    for (let i = 0; i < cardIds.length * 20 - 1; i++) {
      state = nextPracticeCard(state, cardIds, rng);
      seen.push(state.currentId);
    }

    for (let i = 0; i < seen.length; i += cardIds.length) {
      const cycle = seen.slice(i, i + cardIds.length);
      assert.deepEqual(
        [...cycle].sort((a, b) => a - b),
        cardIds,
      );
    }

    for (let i = 1; i < seen.length; i++) {
      assert.notEqual(seen[i], seen[i - 1], `card ${seen[i]} repeated at position ${i}`);
    }
  });

  it("keeps re-showing the only card when there is just one", () => {
    let state: PracticeDeckState = { currentId: 7, queue: [] };
    const rng = mulberry32(1);
    for (let i = 0; i < 5; i++) {
      state = nextPracticeCard(state, [7], rng);
      assert.equal(state.currentId, 7);
      assert.deepEqual(state.queue, []);
    }
  });

  it("defers the current card 4 to 6 cards ahead when enough remain", () => {
    const state: PracticeDeckState = { currentId: 1, queue: [2, 3, 4, 5, 6, 7, 8] };
    const deferred = deferPracticeCard(state, fixedRng([0]));
    assert.equal(deferred.currentId, 1);
    assert.deepEqual(deferred.queue, [2, 3, 4, 1, 5, 6, 7, 8]);

    const deferredLate = deferPracticeCard(state, fixedRng([0.99]));
    assert.deepEqual(deferredLate.queue, [2, 3, 4, 5, 6, 1, 7, 8]);
  });

  it("defers to the end of the queue when fewer cards remain than the delay", () => {
    const state: PracticeDeckState = { currentId: 1, queue: [2] };
    const deferred = deferPracticeCard(state, fixedRng([0]));
    assert.deepEqual(deferred.queue, [2, 1]);
  });

  it("defers to immediate re-show when it is the only card in the deck", () => {
    const state: PracticeDeckState = { currentId: 1, queue: [] };
    const deferred = deferPracticeCard(state, fixedRng([0]));
    assert.deepEqual(deferred.queue, [1]);
  });
});
