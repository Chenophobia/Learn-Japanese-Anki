import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  advanceSlides,
  clearOutgoing,
  initSlides,
  settleEnter,
  slidesOf,
  syncRevealed,
} from "../../../src/client/components/card-slides.ts";

type Item = { cardId: number; label: string };

function item(cardId: number): Item {
  return { cardId, label: `card-${cardId}` };
}

describe("card slide state", () => {
  it("starts with a single idle slide", () => {
    const state = initSlides(item(1), false);
    assert.deepEqual(slidesOf(state), [
      { cardId: 1, item: item(1), revealed: false, phase: "idle" },
    ]);
  });

  it("puts the new card first and the outgoing one second, so the current card is always the first match", () => {
    const state = advanceSlides(initSlides(item(1), false), item(2), false);
    const slides = slidesOf(state);
    assert.equal(slides[0]?.cardId, 2);
    assert.equal(slides[0]?.phase, "enter");
    assert.equal(slides[1]?.cardId, 1);
    assert.equal(slides[1]?.phase, "leave");
  });

  it("never accumulates more than one outgoing slide, even under transitions faster than the cleanup window", () => {
    let state = initSlides(item(1), false);
    for (let cardId = 2; cardId <= 20; cardId++) {
      state = advanceSlides(state, item(cardId), false);
    }
    const slides = slidesOf(state);
    assert.equal(slides.length, 2);
    assert.equal(slides[0]?.cardId, 20);
    assert.equal(slides[1]?.cardId, 19);
  });

  it("collapses to just the new card under reduced motion (instant)", () => {
    const state = advanceSlides(initSlides(item(1), false), item(2), true);
    assert.deepEqual(slidesOf(state), [
      { cardId: 2, item: item(2), revealed: false, phase: "idle" },
    ]);
  });

  it("updates the current card's data in place when the id is unchanged, without starting a transition", () => {
    const state = advanceSlides(
      initSlides(item(1), false),
      { cardId: 1, label: "refreshed" },
      false,
    );
    assert.deepEqual(slidesOf(state), [
      { cardId: 1, item: { cardId: 1, label: "refreshed" }, revealed: false, phase: "idle" },
    ]);
  });

  it("settleEnter moves the current slide from enter to idle without touching outgoing", () => {
    const state = settleEnter(advanceSlides(initSlides(item(1), false), item(2), false));
    const slides = slidesOf(state);
    assert.equal(slides[0]?.phase, "idle");
    assert.equal(slides[1]?.cardId, 1);
  });

  it("clearOutgoing drops the outgoing slide, leaving only the current one", () => {
    const state = clearOutgoing(advanceSlides(initSlides(item(1), false), item(2), false));
    assert.deepEqual(slidesOf(state), [
      { cardId: 2, item: item(2), revealed: false, phase: "enter" },
    ]);
  });

  it("syncRevealed only updates the slide matching the given cardId", () => {
    const state = syncRevealed(advanceSlides(initSlides(item(1), false), item(2), false), 2, true);
    const slides = slidesOf(state);
    assert.equal(slides[0]?.revealed, true);
    assert.equal(slides[1]?.revealed, false);
  });
});
