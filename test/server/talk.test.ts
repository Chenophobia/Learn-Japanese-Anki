import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { z } from "zod/mini";
import { first } from "../../src/server/db/rows.ts";
import { cards, chapters, units, userCards, users } from "../../src/server/db/schema.ts";
import {
  knownWords,
  recordTalkTurn,
  resetVoiceNameCacheForTests,
  speechEnabled,
  synthesizeSentence,
  talkTurnAllowed,
  talkVoiceName,
} from "../../src/server/talk.ts";
import { startStandInVoicevox } from "../support/stand-in-voicevox.ts";
import { createTestDb } from "../support/test-db.ts";

const NOW = new Date("2026-03-10T09:00:00.000Z");

function makeUser(db: ReturnType<typeof createTestDb>, username: string) {
  return first(
    db
      .insert(users)
      .values({ username, passwordHash: "x", createdAt: NOW.toISOString() })
      .returning()
      .all(),
  );
}

function makeUnit(db: ReturnType<typeof createTestDb>, order: number, kind: string) {
  const chapter = first(
    db
      .insert(chapters)
      .values({ order, title: `chapter ${order}`, kind })
      .returning()
      .all(),
  );
  return first(
    db
      .insert(units)
      .values({ chapterId: chapter.id, order, title: `unit ${order}`, kind, dailyCap: 99 })
      .returning()
      .all(),
  );
}

function makeCard(
  db: ReturnType<typeof createTestDb>,
  unitId: number,
  order: number,
  frontJson: string,
  backJson: string,
) {
  return first(db.insert(cards).values({ unitId, order, frontJson, backJson }).returning().all());
}

function learn(db: ReturnType<typeof createTestDb>, userId: number, cardId: number) {
  db.insert(userCards)
    .values({
      userId,
      cardId,
      state: 2,
      stability: 3,
      difficulty: 5,
      due: NOW.toISOString(),
      scheduledDays: 1,
      learningSteps: 0,
      reps: 1,
      lapses: 0,
      lastReview: NOW.toISOString(),
    })
    .run();
}

describe("knownWords", () => {
  it("lists only this user's learned vocab and grammar, by their displayed text", () => {
    const db = createTestDb();
    const alice = makeUser(db, "alice");
    const bob = makeUser(db, "bob");

    const kanaUnit = makeUnit(db, 1, "kana");
    const vocabUnit = makeUnit(db, 2, "vocab");
    const grammarUnit = makeUnit(db, 3, "grammar");

    const kanaCard = makeCard(
      db,
      kanaUnit.id,
      1,
      JSON.stringify({ char: "あ" }),
      JSON.stringify({ romaji: "a", mnemonic: "m" }),
    );
    const vocabCard = makeCard(
      db,
      vocabUnit.id,
      1,
      JSON.stringify({ word: "水" }),
      JSON.stringify({ reading: "みず", meaning: "water", example_sentence: "水を飲む。" }),
    );
    const grammarCard = makeCard(
      db,
      grammarUnit.id,
      1,
      JSON.stringify({ pattern: "〜ている" }),
      JSON.stringify({ meaning: "ongoing", example: "食べている。" }),
    );
    const bobOnlyVocabCard = makeCard(
      db,
      vocabUnit.id,
      2,
      JSON.stringify({ word: "火" }),
      JSON.stringify({ reading: "ひ", meaning: "fire", example_sentence: "火を見る。" }),
    );

    learn(db, alice.id, kanaCard.id);
    learn(db, alice.id, vocabCard.id);
    learn(db, alice.id, grammarCard.id);
    learn(db, bob.id, bobOnlyVocabCard.id);

    const words = knownWords(db, alice.id);
    assert.deepEqual(
      words.sort((a, b) => a.text.localeCompare(b.text)),
      [
        { kind: "grammar", text: "〜ている" },
        { kind: "vocab", text: "水" },
      ].sort((a, b) => a.text.localeCompare(b.text)),
    );
    assert.ok(!words.some((w) => w.text === "火"));
  });

  it("returns nothing for a user with no learned vocab or grammar", () => {
    const db = createTestDb();
    const alice = makeUser(db, "alice");
    assert.deepEqual(knownWords(db, alice.id), []);
  });
});

describe("the daily turn cap", () => {
  it("allows turns under the default of 200 and blocks at the limit, per user and per day", () => {
    const userId = 9001 + Math.floor(Math.random() * 1000);
    const otherUserId = userId + 1;
    const today = new Date("2026-03-11T05:00:00.000Z");
    const tomorrow = new Date("2026-03-12T05:00:00.000Z");

    assert.equal(talkTurnAllowed(userId, today), true);
    for (let i = 0; i < 200; i++) recordTalkTurn(userId, today);
    assert.equal(talkTurnAllowed(userId, today), false);
    assert.equal(talkTurnAllowed(otherUserId, today), true);
    assert.equal(talkTurnAllowed(userId, tomorrow), true);
  });
});

const synthesisBodySchema = z.looseObject({
  speedScale: z.number(),
  prePhonemeLength: z.number(),
});

describe("speech synthesis", () => {
  let engine: Awaited<ReturnType<typeof startStandInVoicevox>>;

  beforeEach(async () => {
    resetVoiceNameCacheForTests();
    engine = await startStandInVoicevox({ name: "Stand-in Voice", speakerId: 7 });
    process.env.VOICEVOX_URL = engine.url;
    process.env.VOICEVOX_SPEAKER = String(engine.speakerId);
  });

  afterEach(async () => {
    delete process.env.VOICEVOX_URL;
    delete process.env.VOICEVOX_SPEAKER;
    await engine.close();
  });

  describe("speechEnabled", () => {
    it("is true when VOICEVOX_URL is set and false when it is not", () => {
      assert.equal(speechEnabled(), true);
      delete process.env.VOICEVOX_URL;
      assert.equal(speechEnabled(), false);
    });
  });

  describe("talkVoiceName", () => {
    it("returns null when VOICEVOX_URL is unset", async () => {
      delete process.env.VOICEVOX_URL;
      assert.equal(await talkVoiceName(), null);
    });

    it("returns the engine's speaker name and caches it", async () => {
      assert.equal(await talkVoiceName(), "Stand-in Voice");
      await engine.close();
      assert.equal(await talkVoiceName(), "Stand-in Voice");
    });

    it("returns null when the engine errors and does not cache that failure", async () => {
      engine.setBehavior({ kind: "error" });
      assert.equal(await talkVoiceName(), null);
      engine.setBehavior({ kind: "ok" });
      assert.equal(await talkVoiceName(), "Stand-in Voice");
    });
  });

  describe("synthesizeSentence", () => {
    it("returns WAV bytes at speed 0.9 and pre-phoneme length 0.3", async () => {
      const audio = await synthesizeSentence("こんにちは。");
      assert.ok(Buffer.isBuffer(audio));
      assert.ok(audio.length > 0);
      const synthesis = engine.requests.find((entry) => entry.path === "/synthesis");
      assert.ok(synthesis);
      const query = synthesisBodySchema.parse(synthesis.body);
      assert.equal(query.speedScale, 0.9);
      assert.equal(query.prePhonemeLength, 0.3);
    });

    it("returns null when the engine answers with an error", async () => {
      engine.setBehavior({ kind: "error" });
      assert.equal(await synthesizeSentence("こんにちは。"), null);
    });

    it("returns null when the engine is unreachable", async () => {
      await engine.close();
      assert.equal(await synthesizeSentence("こんにちは。"), null);
    });

    it("returns null when VOICEVOX_URL is unset", async () => {
      delete process.env.VOICEVOX_URL;
      assert.equal(await synthesizeSentence("こんにちは。"), null);
    });
  });
});
