import assert from "node:assert/strict";
import type { Server } from "node:http";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { z } from "zod/mini";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { createSession, SESSION_COOKIE } from "../../../src/server/auth/session.ts";
import type { Db } from "../../../src/server/db/connect.ts";
import { first } from "../../../src/server/db/rows.ts";
import { cards, chapters, units, userCards, users } from "../../../src/server/db/schema.ts";
import { resetVoiceNameCacheForTests } from "../../../src/server/talk.ts";
import { talkStreamEventSchema } from "../../../src/shared/talk.ts";
import { startStandInClaude } from "../../support/stand-in-claude.ts";
import { startStandInVoicevox } from "../../support/stand-in-voicevox.ts";
import { startStandInWhisper } from "../../support/stand-in-whisper.ts";
import { clientFixture, serve } from "./serve.ts";

const standInRequestSchema = z.object({
  model: z.string(),
  system: z.string(),
  messages: z.array(z.object({ role: z.string() })),
});

let base = "";
let server: Server;
let db: Db;
let standIn: Awaited<ReturnType<typeof startStandInClaude>>;
let voicevox: Awaited<ReturnType<typeof startStandInVoicevox>>;
let whisper: Awaited<ReturnType<typeof startStandInWhisper>>;
let nextUsername = 0;

before(async () => {
  ({ base, server, db } = await serve(clientFixture()));
  standIn = await startStandInClaude();
  voicevox = await startStandInVoicevox({ name: "Stand-in Voice", speakerId: 16 });
  whisper = await startStandInWhisper();
});

after(async () => {
  server.close();
  await standIn.close();
  await voicevox.close();
  await whisper.close();
});

beforeEach(() => {
  process.env.ANTHROPIC_API_KEY = "fake-test-key";
  process.env.ANTHROPIC_BASE_URL = standIn.url;
  delete process.env.CLAUDE_MODEL;
  delete process.env.TALK_DAILY_TURNS;
  delete process.env.VOICEVOX_URL;
  delete process.env.VOICEVOX_SPEAKER;
  delete process.env.WHISPER_URL;
  resetVoiceNameCacheForTests();
  standIn.requests.length = 0;
  standIn.setBehavior({ kind: "reply", chunks: ["こんにちは", "、元気ですか。"] });
  voicevox.requests.length = 0;
  voicevox.setBehavior({ kind: "ok" });
  whisper.requests.length = 0;
  whisper.setBehavior({ kind: "reply", text: "こんにちは" });
});

afterEach(() => {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_BASE_URL;
  delete process.env.CLAUDE_MODEL;
  delete process.env.TALK_DAILY_TURNS;
  delete process.env.VOICEVOX_URL;
  delete process.env.VOICEVOX_SPEAKER;
  delete process.env.WHISPER_URL;
});

function enableVoicevox() {
  process.env.VOICEVOX_URL = voicevox.url;
  process.env.VOICEVOX_SPEAKER = String(voicevox.speakerId);
}

function sessionCookie(value: string): string {
  return `${SESSION_COOKIE}=${value}`;
}

async function signedInUser(knownVocab?: string) {
  nextUsername += 1;
  const username = `talk-user-${nextUsername}`;
  const user = first(
    db
      .insert(users)
      .values({ username, passwordHash: await hashPassword("pw"), createdAt: "2026-01-01" })
      .returning()
      .all(),
  );
  if (knownVocab) {
    const chapter = first(
      db.insert(chapters).values({ order: 1, title: "c", kind: "vocab" }).returning().all(),
    );
    const unit = first(
      db
        .insert(units)
        .values({ chapterId: chapter.id, order: 1, title: "u", kind: "vocab", dailyCap: 99 })
        .returning()
        .all(),
    );
    const card = first(
      db
        .insert(cards)
        .values({
          unitId: unit.id,
          order: 1,
          frontJson: JSON.stringify({ word: knownVocab }),
          backJson: JSON.stringify({
            reading: knownVocab,
            meaning: "m",
            example_sentence: knownVocab,
          }),
        })
        .returning()
        .all(),
    );
    db.insert(userCards)
      .values({
        userId: user.id,
        cardId: card.id,
        state: 2,
        stability: 3,
        difficulty: 5,
        due: "2026-01-01",
        scheduledDays: 1,
        learningSteps: 0,
        reps: 1,
        lapses: 0,
        lastReview: "2026-01-01",
      })
      .run();
  }
  const session = await createSession(db, user.id, false);
  return { user, cookie: sessionCookie(session.id) };
}

async function readNdjson(res: Response) {
  const reader = res.body?.getReader();
  if (!reader) throw new Error("no body");
  const decoder = new TextDecoder();
  let buffer = "";
  const events: ReturnType<typeof talkStreamEventSchema.parse>[] = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newlineAt = buffer.indexOf("\n");
    while (newlineAt !== -1) {
      const line = buffer.slice(0, newlineAt);
      buffer = buffer.slice(newlineAt + 1);
      if (line) {
        const parsed: unknown = JSON.parse(line);
        events.push(talkStreamEventSchema.parse(parsed));
      }
      newlineAt = buffer.indexOf("\n");
    }
  }
  return events;
}

function lastRequest() {
  return standInRequestSchema.parse(standIn.requests.at(-1));
}

describe("GET /api/talk/config", () => {
  it("401s when signed out", async () => {
    const res = await fetch(`${base}/api/talk/config`);
    assert.strictEqual(res.status, 401);
  });

  it("reports enabled with no-store caching when a key is set", async () => {
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/config`, { headers: { cookie } });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("cache-control"), "no-store");
    assert.deepStrictEqual(await res.json(), {
      enabled: true,
      speechEnabled: false,
      voice: null,
      transcribeEnabled: false,
    });
  });

  it("reports the engine's voice name when VOICEVOX_URL is set", async () => {
    enableVoicevox();
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/config`, { headers: { cookie } });
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), {
      enabled: true,
      speechEnabled: true,
      voice: "Stand-in Voice",
      transcribeEnabled: false,
    });
  });

  it("reports transcription enabled when WHISPER_URL is set", async () => {
    process.env.WHISPER_URL = whisper.url;
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/config`, { headers: { cookie } });
    assert.deepStrictEqual(await res.json(), {
      enabled: true,
      speechEnabled: false,
      voice: null,
      transcribeEnabled: true,
    });
  });

  it("reports disabled with no key, and the start endpoint then calls Claude never", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const { cookie } = await signedInUser();
    const configRes = await fetch(`${base}/api/talk/config`, { headers: { cookie } });
    assert.deepStrictEqual(await configRes.json(), {
      enabled: false,
      speechEnabled: false,
      voice: null,
      transcribeEnabled: false,
    });

    const startRes = await fetch(`${base}/api/talk/start`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free" }),
    });
    assert.notStrictEqual(startRes.status, 200);
    assert.strictEqual(standIn.requests.length, 0);
  });
});

describe("POST /api/talk/start and /api/talk/reply", () => {
  it("401s when signed out", async () => {
    const res = await fetch(`${base}/api/talk/start`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({ topic: "free" }),
    });
    assert.strictEqual(res.status, 401);
  });

  it("refuses a cross-origin request", async () => {
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/start`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example", cookie },
      body: JSON.stringify({ topic: "free" }),
    });
    assert.strictEqual(res.status, 403);
    assert.strictEqual(standIn.requests.length, 0);
  });

  it("streams the partner's opening line piece by piece, with no-store caching", async () => {
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/start`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "restaurant" }),
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("cache-control"), "no-store");
    const events = await readNdjson(res);
    const deltas = events.filter((e) => e.type === "delta");
    assert.ok(deltas.length >= 2, "expected more than one delta chunk");
    assert.strictEqual(deltas.map((e) => e.text).join(""), "こんにちは、元気ですか。");
    assert.deepStrictEqual(events.at(-1), { type: "done" });
  });

  it("sends the fixed instructions, the topic, known vocab/grammar and the talk so far", async () => {
    const { cookie } = await signedInUser("水");
    const res = await fetch(`${base}/api/talk/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({
        topic: "shopping",
        history: [{ role: "partner", text: "こんにちは。" }],
        message: "こんにちは、元気です。",
      }),
    });
    assert.strictEqual(res.status, 200);
    await readNdjson(res);

    const request = lastRequest();
    assert.strictEqual(request.model, "claude-haiku-5-5");
    assert.match(request.system, /N4/);
    assert.match(request.system, /shopping for something in a store/);
    assert.match(request.system, /水/);
    assert.deepStrictEqual(
      request.messages.map((m) => m.role),
      ["assistant", "user"],
    );
  });

  it("uses CLAUDE_MODEL when set", async () => {
    process.env.CLAUDE_MODEL = "claude-opus-5-5";
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/start`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free" }),
    });
    await readNdjson(res);
    assert.strictEqual(lastRequest().model, "claude-opus-5-5");
  });

  it("never lists another user's words, and never a card they have not learned", async () => {
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/start`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free" }),
    });
    await readNdjson(res);
    assert.match(lastRequest().system, /has not yet learned/);
  });

  it("400s a talk over 60 lines or a line over 500 characters, and calls Claude never", async () => {
    const { cookie } = await signedInUser();

    const longHistory = Array.from({ length: 60 }, (_, i) => ({
      role: i % 2 === 0 ? ("partner" as const) : ("user" as const),
      text: "line",
    }));
    const tooManyLines = await fetch(`${base}/api/talk/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free", history: longHistory, message: "one more" }),
    });
    assert.strictEqual(tooManyLines.status, 400);

    const tooLongLine = await fetch(`${base}/api/talk/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free", history: [], message: "a".repeat(501) }),
    });
    assert.strictEqual(tooLongLine.status, 400);
    assert.strictEqual(standIn.requests.length, 0);
  });

  it("429s past the daily cap, per user, and calls Claude never past that point", async () => {
    process.env.TALK_DAILY_TURNS = "1";
    const { cookie } = await signedInUser();
    const other = await signedInUser();

    const first = await fetch(`${base}/api/talk/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free", history: [], message: "hi" }),
    });
    assert.strictEqual(first.status, 200);
    await readNdjson(first);

    const second = await fetch(`${base}/api/talk/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free", history: [], message: "hi again" }),
    });
    assert.strictEqual(second.status, 429);
    assert.strictEqual(standIn.requests.length, 1);

    const othersTurn = await fetch(`${base}/api/talk/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie: other.cookie },
      body: JSON.stringify({ topic: "free", history: [], message: "hi" }),
    });
    assert.strictEqual(othersTurn.status, 200);
  });

  it("ends the stream with an error event, never done, on a refusal", async () => {
    standIn.setBehavior({ kind: "reply", chunks: ["なぜ"], stopReason: "refusal" });
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free", history: [], message: "hi" }),
    });
    const events = await readNdjson(res);
    assert.deepStrictEqual(events.at(-1), { type: "error" });
    assert.ok(!events.some((e) => e.type === "done"));
  });

  it("ends the stream with an error event on a cut-off reply", async () => {
    standIn.setBehavior({ kind: "reply", chunks: ["とても"], stopReason: "max_tokens" });
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free", history: [], message: "hi" }),
    });
    const events = await readNdjson(res);
    assert.deepStrictEqual(events.at(-1), { type: "error" });
  });

  it("ends the stream with an error event when Claude itself errors", async () => {
    standIn.setBehavior({ kind: "error" });
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free", history: [], message: "hi" }),
    });
    const events = await readNdjson(res);
    assert.deepStrictEqual(events, [{ type: "error" }]);
  });
});

describe("POST /api/talk/transcribe", () => {
  function postClip(body: BodyInit, cookie: string, origin = base) {
    return fetch(`${base}/api/talk/transcribe`, {
      method: "POST",
      headers: { "content-type": "audio/webm", origin, cookie },
      body,
    });
  }

  it("asks Whisper for Japanese JSON and returns the trimmed text", async () => {
    process.env.WHISPER_URL = whisper.url;
    whisper.setBehavior({ kind: "reply", text: " こんにちは \n" });
    const { cookie } = await signedInUser();
    const res = await postClip(new Uint8Array([1, 2, 3, 4]), cookie);
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { text: "こんにちは" });
    assert.strictEqual(whisper.requests.length, 1);
    const request = first(whisper.requests);
    assert.strictEqual(request.language, "ja");
    assert.strictEqual(request.responseFormat, "json");
    assert.strictEqual(request.hasFile, true);
  });

  it("refuses a clip over 2 MB with 413 and forwards nothing", async () => {
    process.env.WHISPER_URL = whisper.url;
    const { cookie } = await signedInUser();
    const res = await postClip(new Uint8Array(2 * 1024 * 1024 + 1), cookie);
    assert.strictEqual(res.status, 413);
    assert.strictEqual(whisper.requests.length, 0);
  });

  it("404s with WHISPER_URL unset", async () => {
    const { cookie } = await signedInUser();
    const res = await postClip(new Uint8Array([1, 2, 3, 4]), cookie);
    assert.strictEqual(res.status, 404);
    assert.strictEqual(whisper.requests.length, 0);
  });

  it("502s when Whisper answers with an error, adding no text", async () => {
    process.env.WHISPER_URL = whisper.url;
    whisper.setBehavior({ kind: "status", status: 500 });
    const { cookie } = await signedInUser();
    const res = await postClip(new Uint8Array([1, 2, 3, 4]), cookie);
    assert.strictEqual(res.status, 502);
    const body: unknown = await res.json();
    assert.deepStrictEqual(body, { error: "Could not reach the voice service." });
  });

  it("502s when Whisper is unreachable", async () => {
    process.env.WHISPER_URL = "http://127.0.0.1:1";
    const { cookie } = await signedInUser();
    const res = await postClip(new Uint8Array([1, 2, 3, 4]), cookie);
    assert.strictEqual(res.status, 502);
  });

  it("401s when signed out", async () => {
    process.env.WHISPER_URL = whisper.url;
    const res = await fetch(`${base}/api/talk/transcribe`, {
      method: "POST",
      headers: { "content-type": "audio/webm", origin: base },
      body: new Uint8Array([1, 2, 3, 4]),
    });
    assert.strictEqual(res.status, 401);
    assert.strictEqual(whisper.requests.length, 0);
  });

  it("refuses a cross-origin request", async () => {
    process.env.WHISPER_URL = whisper.url;
    const { cookie } = await signedInUser();
    const res = await postClip(new Uint8Array([1, 2, 3, 4]), cookie, "https://evil.example");
    assert.strictEqual(res.status, 403);
    assert.strictEqual(whisper.requests.length, 0);
  });
});

const TWO_LINE_HISTORY = [
  { role: "partner" as const, text: "こんにちは。" },
  { role: "user" as const, text: "こんにちは、元気です。" },
  { role: "partner" as const, text: "それはよかったです。" },
  { role: "user" as const, text: "ありがとう。" },
];

function reviewBody(
  corrections: unknown[] = [],
  newWords: unknown[] = [],
  encouragement = "Nice work!",
) {
  return { corrections, newWords, encouragement };
}

describe("POST /api/talk/review", () => {
  it("401s when signed out", async () => {
    const res = await fetch(`${base}/api/talk/review`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({ topic: "free", history: TWO_LINE_HISTORY }),
    });
    assert.strictEqual(res.status, 401);
    assert.strictEqual(standIn.requests.length, 0);
  });

  it("refuses a cross-origin request", async () => {
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/review`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example", cookie },
      body: JSON.stringify({ topic: "free", history: TWO_LINE_HISTORY }),
    });
    assert.strictEqual(res.status, 403);
    assert.strictEqual(standIn.requests.length, 0);
  });

  it("400s with fewer than two lines from the user, and calls Claude never", async () => {
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/review`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({
        topic: "free",
        history: [{ role: "user", text: "こんにちは。" }],
      }),
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(standIn.requests.length, 0);
  });

  it("answers with the review Claude sent, with no-store caching", async () => {
    standIn.setBehavior({
      kind: "reply",
      chunks: [JSON.stringify(reviewBody([{ written: "a", corrected: "b", why: "c" }]))],
    });
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/review`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "restaurant", history: TWO_LINE_HISTORY }),
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("cache-control"), "no-store");
    assert.deepStrictEqual(
      await res.json(),
      reviewBody([{ written: "a", corrected: "b", why: "c" }]),
    );
    const request = lastRequest();
    assert.match(request.system, /restaurant/);
  });

  it("502s when the answer does not fit the fixed shape", async () => {
    standIn.setBehavior({
      kind: "reply",
      chunks: [JSON.stringify({ corrections: "not an array" })],
    });
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/review`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free", history: TWO_LINE_HISTORY }),
    });
    assert.strictEqual(res.status, 502);
  });

  it("502s when Claude itself errors", async () => {
    standIn.setBehavior({ kind: "error" });
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/review`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free", history: TWO_LINE_HISTORY }),
    });
    assert.strictEqual(res.status, 502);
  });

  it("502s on a refusal", async () => {
    standIn.setBehavior({
      kind: "reply",
      chunks: [JSON.stringify(reviewBody())],
      stopReason: "refusal",
    });
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/review`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free", history: TWO_LINE_HISTORY }),
    });
    assert.strictEqual(res.status, 502);
  });

  it("counts as one line toward the daily cap", async () => {
    process.env.TALK_DAILY_TURNS = "1";
    standIn.setBehavior({ kind: "reply", chunks: [JSON.stringify(reviewBody())] });
    const { cookie } = await signedInUser();

    const review = await fetch(`${base}/api/talk/review`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free", history: TWO_LINE_HISTORY }),
    });
    assert.strictEqual(review.status, 200);

    const reply = await fetch(`${base}/api/talk/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ topic: "free", history: [], message: "hi" }),
    });
    assert.strictEqual(reply.status, 429);
    assert.strictEqual(standIn.requests.length, 1);
  });
});

describe("POST /api/talk/speech", () => {
  it("401s when signed out", async () => {
    enableVoicevox();
    const res = await fetch(`${base}/api/talk/speech`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({ text: "こんにちは。" }),
    });
    assert.strictEqual(res.status, 401);
  });

  it("refuses a cross-origin request", async () => {
    enableVoicevox();
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/speech`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example", cookie },
      body: JSON.stringify({ text: "こんにちは。" }),
    });
    assert.strictEqual(res.status, 403);
    assert.strictEqual(voicevox.requests.length, 0);
  });

  it("400s a line over 200 characters", async () => {
    enableVoicevox();
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/speech`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ text: "あ".repeat(201) }),
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(voicevox.requests.length, 0);
  });

  it("503s when VOICEVOX_URL is unset", async () => {
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/speech`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ text: "こんにちは。" }),
    });
    assert.strictEqual(res.status, 503);
  });

  it("returns audio/wav bytes when the engine is up", async () => {
    enableVoicevox();
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/speech`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ text: "こんにちは。" }),
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("content-type"), "audio/wav");
    assert.strictEqual(res.headers.get("cache-control"), "no-store");
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.ok(bytes.length > 0);
  });

  it("502s when the engine answers with an error", async () => {
    enableVoicevox();
    voicevox.setBehavior({ kind: "error" });
    const { cookie } = await signedInUser();
    const res = await fetch(`${base}/api/talk/speech`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ text: "こんにちは。" }),
    });
    assert.strictEqual(res.status, 502);
  });
});
