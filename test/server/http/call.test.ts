import assert from "node:assert/strict";
import type { Server } from "node:http";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { z } from "zod/mini";
import { createSession, SESSION_COOKIE } from "../../../src/server/auth/session.ts";
import type { Db } from "../../../src/server/db/connect.ts";
import { first } from "../../../src/server/db/rows.ts";
import { startStandInOpenai } from "../../support/stand-in-openai.ts";
import { addUser, studyCard } from "../../support/studied-cards.ts";
import { clientFixture, serve } from "./serve.ts";

const KEY = "fake-test-key";
const OFFER = "v=0 offer";
const ANSWER = { session: { id: "live_1" }, transport: { type: "webrtc", sdp: "v=0 answer" } };
const SETTINGS = {
  OPENAI_API_KEY: KEY,
  CLAUDE_MODEL: "old-model",
  TALK_DAILY_TURNS: "1",
  VOICEVOX_URL: "http://127.0.0.1:9",
};

const requestSchema = z.object({
  session: z.looseObject({
    model: z.string(),
    audio: z.object({ output: z.object({ voice: z.string() }) }),
    instructions: z.string(),
    input: z.array(
      z.object({
        type: z.string(),
        role: z.string(),
        content: z.array(z.object({ type: z.string(), text: z.string() })),
      }),
    ),
    store: z.boolean(),
  }),
  transport: z.object({ type: z.string(), sdp: z.string() }),
});

let base = "";
let server: Server;
let db: Db;
let cookie = "";
let standIn: Awaited<ReturnType<typeof startStandInOpenai>>;

before(async () => {
  ({ base, server, db } = await serve(clientFixture()));
  standIn = await startStandInOpenai();
  const userId = addUser(db, "caller");
  studyCard(db, userId, "vocab", "図書館", "2026-03-01T09:00:00.000Z");
  studyCard(db, userId, "grammar", "〜たことがある", "2026-03-02T09:00:00.000Z");
  cookie = `${SESSION_COOKIE}=${(await createSession(db, userId, false)).id}`;
});

after(async () => {
  server.close();
  await standIn.close();
});

beforeEach(() => {
  Object.assign(process.env, SETTINGS, { OPENAI_BASE_URL: standIn.url });
  standIn.requests.length = 0;
  standIn.replyWith(200, ANSWER);
});

afterEach(() => {
  for (const name of [...Object.keys(SETTINGS), "OPENAI_BASE_URL"]) delete process.env[name];
});

async function call(headers: Record<string, string> = {}, body: unknown = { sdp: OFFER }) {
  const res = await fetch(`${base}/api/talk/call`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base, cookie, ...headers },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  const reply: unknown = JSON.parse(text);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.ok(!text.includes(KEY));
  return { status: res.status, reply };
}

describe("POST /api/talk/call", () => {
  it("opens a session with the key and passes the answer back", async () => {
    assert.deepEqual(await call(), { status: 200, reply: { sdp: ANSWER.transport.sdp } });

    assert.equal(standIn.requests.length, 1);
    const request = first(standIn.requests);
    assert.equal(request.path, "/v1/live/sessions");
    assert.equal(request.authorization, `Bearer ${KEY}`);
    const { session, transport } = requestSchema.parse(request.body);
    assert.deepEqual(transport, { type: "webrtc", sdp: OFFER });
    assert.equal(session.model, "gpt-live-1.2");
    assert.equal(session.audio.output.voice, "harema");
    assert.equal(session.store, false);
    assert.ok(!("delegation" in session));
  });

  it("tells the partner how to speak and what the learner has studied", async () => {
    await call();
    const { session } = requestSchema.parse(first(standIn.requests).body);
    for (const rule of [
      /polite, everyday Japanese .* JLPT N4 level/,
      /normal, lively conversation speed\. Do not speak slowly unless the learner asks/,
      /turns short/,
      /speaks English, says they don't understand, or seems stuck, explain briefly in English and then go back to Japanese/,
      /correct it by saying the line back correctly/,
      /Never hand work to a backend/,
      /〜たことがある, 図書館/,
    ]) {
      assert.match(session.instructions, rule);
    }
  });

  it("puts its rules under the three headings the service's guide asks for", async () => {
    await call();
    const { session } = requestSchema.parse(first(standIn.requests).body);
    const [, backchannel = "", interruption = "", delegation = ""] = session.instructions.split(
      /^(?:Backchannel|Interruption|Delegation) policy:\n/m,
    );
    assert.match(
      session.instructions,
      /Backchannel policy:[\s\S]*Interruption policy:[\s\S]*Delegation/,
    );
    assert.match(backchannel, /\S/);
    for (const rule of [
      /Stop speaking at once when the learner talks, even in the middle of a sentence\./,
      /Listen until they finish\./,
      /Answer their latest request and do not pick up the old answer again\./,
    ]) {
      assert.match(interruption, rule);
    }
    assert.equal(delegation, "Never hand work to a backend. Answer everything yourself.");
  });

  it("asks the partner to speak first", async () => {
    await call();
    const { session } = requestSchema.parse(first(standIn.requests).body);
    assert.equal(session.input.length, 1);
    const message = first(session.input);
    assert.equal(message.type, "message");
    assert.equal(message.role, "developer");
    assert.equal(first(message.content).type, "input_text");
    assert.match(first(message.content).text, /Greet the learner in Japanese/);
  });

  it("accepts an offer larger than the app's other request bodies", async () => {
    assert.equal((await call({}, { sdp: "a".repeat(20_000) })).status, 200);
  });

  it("says so when the server has no key, without calling the service", async () => {
    delete process.env.OPENAI_API_KEY;
    assert.deepEqual(await call(), { status: 503, reply: { error: "no-key" } });
    assert.equal(standIn.requests.length, 0);
  });

  it("treats a refused key as no key", async () => {
    standIn.replyWith(401, { error: { code: "invalid_api_key", message: `bad ${KEY}` } });
    assert.deepEqual(await call(), { status: 503, reply: { error: "no-key" } });
  });

  for (const code of [
    "insufficient_quota",
    "credit_balance_exhausted",
    "organization_spend_limit_exceeded",
    "project_spend_limit_exceeded",
    "api_key_spend_limit_exceeded",
    "organization_usage_limit_exceeded",
  ]) {
    it(`says there is no credit left for a 429 with ${code}`, async () => {
      standIn.replyWith(429, { error: { code, type: "invalid_request_error" } });
      assert.deepEqual(await call(), { status: 402, reply: { error: "no-credit" } });
    });
  }

  it("does not call too many requests a lack of credit", async () => {
    standIn.replyWith(429, { error: { code: "rate_limit_exceeded", type: "requests" } });
    assert.deepEqual(await call(), { status: 502, reply: { error: "unavailable" } });
  });

  it("reports the service as unavailable when it fails", async () => {
    standIn.replyWith(500, { error: { message: `boom ${KEY}` } });
    assert.deepEqual(await call(), { status: 502, reply: { error: "unavailable" } });
  });

  it("reports the service as unavailable when its answer has no connection in it", async () => {
    standIn.replyWith(200, { session: { id: "live_1" } });
    assert.deepEqual(await call(), { status: 502, reply: { error: "unavailable" } });
  });

  it("reports the service as unavailable when it cannot be reached", async () => {
    process.env.OPENAI_BASE_URL = "http://127.0.0.1:1/v1";
    assert.deepEqual(await call(), { status: 502, reply: { error: "unavailable" } });
  });

  it("rejects a request without an offer", async () => {
    assert.equal((await call({}, {})).status, 400);
    assert.equal(standIn.requests.length, 0);
  });

  it("401s when signed out", async () => {
    assert.equal((await call({ cookie: "" })).status, 401);
    assert.equal(standIn.requests.length, 0);
  });

  it("403s from another origin", async () => {
    assert.equal((await call({ origin: "https://elsewhere.example" })).status, 403);
    assert.equal(standIn.requests.length, 0);
  });
});
