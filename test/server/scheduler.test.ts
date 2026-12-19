import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Rating, State } from "ts-fsrs";
import { at } from "../../src/server/db/rows.ts";
import {
  applyRating,
  formatInterval,
  newUserCard,
  previewRatings,
} from "../../src/server/scheduler.ts";

const NOW = new Date("2026-01-01T09:00:00.000Z");

describe("newUserCard", () => {
  it("starts in the New state, due now, never reviewed", () => {
    const row = newUserCard(NOW);
    assert.strictEqual(row.state, State.New);
    assert.strictEqual(row.due, NOW.toISOString());
    assert.strictEqual(row.reps, 0);
    assert.strictEqual(row.lapses, 0);
    assert.strictEqual(row.lastReview, null);
  });
});

describe("previewRatings", () => {
  it("returns four options labelled Again through Easy", () => {
    const previews = previewRatings(newUserCard(NOW), NOW);
    assert.deepStrictEqual(
      previews.map((p) => p.label),
      ["Again", "Hard", "Good", "Easy"],
    );
    assert.deepStrictEqual(
      previews.map((p) => p.rating),
      [1, 2, 3, 4],
    );
  });

  it("gives every option a non-empty interval label", () => {
    for (const preview of previewRatings(newUserCard(NOW), NOW)) {
      assert.match(preview.interval, /\S/);
    }
  });

  it("never schedules Easy sooner than Good", () => {
    let row = newUserCard(NOW);
    row = applyRating(row, Rating.Good, NOW).next;
    const later = new Date("2026-01-05T09:00:00.000Z");
    row = applyRating(row, Rating.Good, later).next;

    const much = new Date("2026-01-20T09:00:00.000Z");
    const good = applyRating(row, Rating.Good, much).next;
    const easy = applyRating(row, Rating.Easy, much).next;
    assert.ok(new Date(easy.due).getTime() > new Date(good.due).getTime());
  });

  it("keeps the button ordering invariant hard <= good < easy across many card states", () => {
    const seeds = [
      NOW,
      new Date("2026-01-03T09:00:00.000Z"),
      new Date("2026-01-10T09:00:00.000Z"),
      new Date("2026-02-15T09:00:00.000Z"),
      new Date("2026-06-01T09:00:00.000Z"),
    ];
    let row = newUserCard(NOW);
    for (const moment of seeds) {
      const previews = previewRatings(row, moment);
      const hard = at(previews, 1);
      const good = at(previews, 2);
      const easy = at(previews, 3);
      assert.strictEqual(hard.rating, Rating.Hard);
      assert.strictEqual(good.rating, Rating.Good);
      assert.strictEqual(easy.rating, Rating.Easy);

      const hardDue = applyRating(row, Rating.Hard, moment).next.due;
      const goodDue = applyRating(row, Rating.Good, moment).next.due;
      const easyDue = applyRating(row, Rating.Easy, moment).next.due;
      assert.ok(new Date(hardDue).getTime() <= new Date(goodDue).getTime());
      assert.ok(new Date(goodDue).getTime() < new Date(easyDue).getTime());

      row = applyRating(row, Rating.Good, moment).next;
    }
  });
});

describe("applyRating", () => {
  it("advances reps and stamps lastReview", () => {
    const { next } = applyRating(newUserCard(NOW), Rating.Good, NOW);
    assert.strictEqual(next.reps, 1);
    assert.strictEqual(next.lastReview, NOW.toISOString());
    assert.notStrictEqual(next.state, State.New);
  });

  it("pushes the due date into the future", () => {
    const { next } = applyRating(newUserCard(NOW), Rating.Good, NOW);
    assert.ok(new Date(next.due).getTime() > NOW.getTime());
  });

  it("counts a lapse when a Review-state card is rated Again", () => {
    let row = newUserCard(NOW);
    row = applyRating(row, Rating.Easy, NOW).next;
    assert.strictEqual(row.state, State.Review);
    const later = new Date("2026-02-01T09:00:00.000Z");
    const { next } = applyRating(row, Rating.Again, later);
    assert.strictEqual(next.lapses, 1);
    assert.strictEqual(next.state, State.Relearning);
  });

  it("produces a log snapshotting the pre-review state", () => {
    const row = newUserCard(NOW);
    const { log } = applyRating(row, Rating.Good, NOW);
    assert.strictEqual(log.rating, Rating.Good);
    assert.strictEqual(log.reviewedAt, NOW.toISOString());
    assert.strictEqual(log.state, State.New);
  });

  it("keeps the FSRS-6 model, whose first rating sets these memory values", () => {
    const first = [
      { rating: Rating.Again, stability: 0.212, difficulty: 6.4133 },
      { rating: Rating.Hard, stability: 1.2931, difficulty: 5.11217071 },
      { rating: Rating.Good, stability: 2.3065, difficulty: 2.11810397 },
      { rating: Rating.Easy, stability: 8.2956, difficulty: 1 },
    ];
    for (const { rating, stability, difficulty } of first) {
      const { next } = applyRating(newUserCard(NOW), rating, NOW);
      assert.strictEqual(next.stability, stability);
      assert.strictEqual(next.difficulty, difficulty);
    }
  });

  it("round-trips through ISO strings without drift", () => {
    let row = newUserCard(NOW);
    for (const [i, rating] of (
      [Rating.Good, Rating.Hard, Rating.Good, Rating.Easy] as const
    ).entries()) {
      const at = new Date(new Date(row.due).getTime() + i * 1000);
      row = applyRating(row, rating, at).next;
      assert.strictEqual(Number.isFinite(new Date(row.due).getTime()), true);
      assert.strictEqual(Number.isFinite(row.stability), true);
      assert.strictEqual(Number.isFinite(row.difficulty), true);
    }
  });
});

describe("formatInterval", () => {
  const from = new Date("2026-01-01T00:00:00.000Z");
  const plus = (ms: number) => new Date(from.getTime() + ms);

  it("formats minutes, hours, days, months and years", () => {
    assert.strictEqual(formatInterval(from, plus(30 * 1000)), "<1m");
    assert.strictEqual(formatInterval(from, plus(10 * 60 * 1000)), "10m");
    assert.strictEqual(formatInterval(from, plus(3 * 60 * 60 * 1000)), "3h");
    assert.strictEqual(formatInterval(from, plus(5 * 24 * 60 * 60 * 1000)), "5d");
    assert.strictEqual(formatInterval(from, plus(70 * 24 * 60 * 60 * 1000)), "2.3mo");
    assert.strictEqual(formatInterval(from, plus(500 * 24 * 60 * 60 * 1000)), "1.4y");
  });
});
