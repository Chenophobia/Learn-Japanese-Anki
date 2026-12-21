import { readFile } from "node:fs/promises";
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import { join } from "node:path";
import { Rating } from "ts-fsrs";
import { z } from "zod/mini";
import type { MapData, PracticeData, StatsData, StudyData } from "../../shared/api.ts";
import { parseCardFaces } from "../../shared/cards.ts";
import {
  TALK_REVIEW_MIN_USER_LINES,
  TALK_SPEECH_MAX_CHARS,
  type TalkConfigData,
  type TalkStreamEvent,
  type TalkTopicId,
  type TalkTranscribeResponse,
  talkHistoryValid,
  talkReplyRequestSchema,
  talkReviewRequestSchema,
  talkSpeechRequestSchema,
  talkStartRequestSchema,
  talkTopicById,
} from "../../shared/talk.ts";
import { routeForSession } from "../auth/guard.ts";
import { originAllowed } from "../auth/origin.ts";
import { verifyPassword } from "../auth/password.ts";
import { safeNextPath } from "../auth/safe-redirect.ts";
import {
  createSession,
  invalidateSession,
  SESSION_COOKIE,
  sessionMaxAge,
  validateSession,
} from "../auth/session.ts";
import { getUserByUsername } from "../auth/users.ts";
import type { Db } from "../db/connect.ts";
import { practiceCards, practiceTopics } from "../practice.ts";
import { chapterProgress } from "../progress.ts";
import { currentUnitId, nextDueTime, nextQueueItem, queueCounts, recordReview } from "../queue.ts";
import { previewRatings } from "../scheduler.ts";
import { userStats } from "../stats.ts";
import {
  knownWords,
  recordTalkTurn,
  speechEnabled,
  streamTalkReply,
  synthesizeSentence,
  talkEnabled,
  talkReview,
  talkTurnAllowed,
  talkVoiceName,
} from "../talk.ts";
import { utcDayStart } from "../utc-day.ts";
import { MAX_CLIP_BYTES, transcribe, whisperUrl } from "../whisper.ts";
import {
  clearedSessionCookieHeader,
  parseCookies,
  sessionCookieHeader,
  themeCookieHeader,
  themeOf,
} from "./cookies.ts";
import type { ErrorReporter } from "./error-reporter.ts";
import { renderIndex } from "./page.ts";
import { type Asset, parseRange, readAsset } from "./static.ts";

type AppConfig = { clientDir: string; db: Db };

const MAX_BODY_BYTES = 8192;

const loginBodySchema = z.object({
  username: z.string(),
  password: z.string(),
  remember: z.unknown(),
});

const darkThemeBodySchema = z.object({ theme: z.literal("dark") });

const rateBodySchema = z.object({
  cardId: z.int(),
  rating: z.literal([Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]),
});

async function readBodyBytes(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    if (!Buffer.isBuffer(chunk)) throw new Error("request body is not bytes");
    size += chunk.length;
    if (size > maxBytes) throw new Error("body too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const text = (await readBodyBytes(req, MAX_BODY_BYTES)).toString("utf8");
  if (!text) return {};
  const body: unknown = JSON.parse(text);
  return body;
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders: Record<string, string> = {},
) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

async function currentUser(db: Db, req: IncomingMessage) {
  const sessionId = parseCookies(req.headers.cookie).get(SESSION_COOKIE);
  const user = sessionId ? await validateSession(db, sessionId) : null;
  const staleCookie = sessionId !== undefined && user === null;
  return { user, staleCookie };
}

function rejectCrossOrigin(req: IncomingMessage, res: ServerResponse): boolean {
  if (originAllowed(req.headers.origin, req.headers.host)) return false;
  sendJson(res, 403, { error: "Forbidden" });
  return true;
}

async function requireUser(
  config: AppConfig,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<{ id: number; username: string } | null> {
  const { user, staleCookie } = await currentUser(config.db, req);
  if (user) return user;
  const headers = staleCookie ? { "set-cookie": clearedSessionCookieHeader(SESSION_COOKIE) } : {};
  sendJson(res, 401, { error: "Unauthorized" }, headers);
  return null;
}

async function handleLogin(config: AppConfig, req: IncomingMessage, res: ServerResponse, url: URL) {
  if (rejectCrossOrigin(req, res)) return;
  const parsed = loginBodySchema.safeParse(await readJsonBody(req).catch(() => undefined));
  if (!parsed.success) {
    sendJson(res, 400, { error: "Malformed request." });
    return;
  }
  const username = parsed.data.username.trim();
  const remember = parsed.data.remember === true;
  const user = getUserByUsername(config.db, username);
  const ok = user ? await verifyPassword(user.passwordHash, parsed.data.password) : false;
  if (!user || !ok) {
    sendJson(res, 400, { error: "Incorrect username or password.", username });
    return;
  }
  const session = await createSession(config.db, user.id, remember);
  sendJson(
    res,
    200,
    { redirectTo: safeNextPath(url.searchParams.get("next")) },
    { "set-cookie": sessionCookieHeader(SESSION_COOKIE, session.id, sessionMaxAge(remember)) },
  );
}

async function handleTheme(req: IncomingMessage, res: ServerResponse) {
  if (rejectCrossOrigin(req, res)) return;
  let body: unknown;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: "Malformed request." });
    return;
  }
  const theme = darkThemeBodySchema.safeParse(body).success ? "dark" : "light";
  sendJson(res, 200, { theme }, { "set-cookie": themeCookieHeader(theme) });
}

async function handleMap(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const user = await requireUser(config, req, res);
  if (!user) return;
  sendJson(res, 200, {
    chapters: chapterProgress(config.db, user.id),
    counts: queueCounts(config.db, user.id),
  } satisfies MapData);
}

async function handleStats(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const user = await requireUser(config, req, res);
  if (!user) return;
  sendJson(res, 200, {
    stats: userStats(config.db, user.id),
    chapters: chapterProgress(config.db, user.id),
  } satisfies StatsData);
}

async function handleStudy(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const user = await requireUser(config, req, res);
  if (!user) return;
  const now = new Date();
  const counts = queueCounts(config.db, user.id, now);
  const queueItem = nextQueueItem(config.db, user.id, now);

  if (!queueItem) {
    const curriculumFinished = currentUnitId(config.db, user.id) === null;
    const next = curriculumFinished ? null : nextDueTime(config.db, user.id, now);
    const laterToday = next && next < utcDayStart(now, 1) ? next.toISOString() : null;
    sendJson(res, 200, { counts, item: null, curriculumFinished, laterToday } satisfies StudyData);
    return;
  }

  sendJson(res, 200, {
    counts,
    curriculumFinished: false,
    laterToday: null,
    item: {
      cardId: queueItem.cardId,
      unitTitle: queueItem.unitTitle,
      isNew: queueItem.isNew,
      ...parseCardFaces(queueItem.unitKind, queueItem.frontJson, queueItem.backJson),
      previews: previewRatings(queueItem.row, now),
    },
  } satisfies StudyData);
}

async function handlePractice(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const user = await requireUser(config, req, res);
  if (!user) return;
  sendJson(res, 200, {
    chapters: practiceTopics(config.db, user.id),
    cards: practiceCards(config.db, user.id).map((row) => ({
      cardId: row.cardId,
      topicId: row.topicId,
      missCount: row.missCount,
      lastMissedAt: row.lastMissedAt,
      ...parseCardFaces(row.unitKind, row.frontJson, row.backJson),
    })),
  } satisfies PracticeData);
}

async function handleRate(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  if (rejectCrossOrigin(req, res)) return;
  const user = await requireUser(config, req, res);
  if (!user) return;

  const parsed = rateBodySchema.safeParse(await readJsonBody(req).catch(() => undefined));
  if (!parsed.success) {
    sendJson(res, 400, { error: "Invalid review." });
    return;
  }
  const body = parsed.data;

  const now = new Date();
  const expected = nextQueueItem(config.db, user.id, now);
  if (!expected || expected.cardId !== body.cardId) {
    sendJson(res, 409, { error: "That card already moved on — showing your current card." });
    return;
  }

  recordReview(config.db, user.id, body.cardId, body.rating, now);
  sendJson(res, 200, { ok: true });
}

async function handleTalkConfig(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const user = await requireUser(config, req, res);
  if (!user) return;
  sendJson(res, 200, {
    enabled: talkEnabled(),
    speechEnabled: speechEnabled(),
    voice: await talkVoiceName(),
    transcribeEnabled: Boolean(whisperUrl()),
  } satisfies TalkConfigData);
}

async function handleTalkSpeech(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  if (rejectCrossOrigin(req, res)) return;
  const user = await requireUser(config, req, res);
  if (!user) return;
  const parsed = talkSpeechRequestSchema.safeParse(await readJsonBody(req).catch(() => undefined));
  if (!parsed.success) {
    sendJson(res, 400, { error: "Malformed request." });
    return;
  }
  if (parsed.data.text.length > TALK_SPEECH_MAX_CHARS) {
    sendJson(res, 400, { error: "That line is too long to speak." });
    return;
  }
  if (!speechEnabled()) {
    sendJson(res, 503, { error: "Speech is not set up on this server." });
    return;
  }
  const audio = await synthesizeSentence(parsed.data.text);
  if (audio === null) {
    sendJson(res, 502, { error: "The voice is unavailable right now." });
    return;
  }
  res.writeHead(200, { "content-type": "audio/wav", "cache-control": "no-store" });
  res.end(audio);
}

async function respondWithTalkStream(
  req: IncomingMessage,
  res: ServerResponse,
  makeStream: (signal: AbortSignal) => AsyncGenerator<TalkStreamEvent>,
) {
  const controller = new AbortController();
  req.on("close", () => controller.abort());
  res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
  try {
    for await (const event of makeStream(controller.signal)) {
      res.write(`${JSON.stringify(event)}\n`);
    }
  } finally {
    res.end();
  }
}

async function requireTalkUser(
  config: AppConfig,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<{ id: number; username: string } | null> {
  if (rejectCrossOrigin(req, res)) return null;
  const user = await requireUser(config, req, res);
  if (!user) return null;
  if (!talkEnabled()) {
    sendJson(res, 503, { error: "Talk is not set up on this server." });
    return null;
  }
  return user;
}

async function handleTalkStart(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const user = await requireTalkUser(config, req, res);
  if (!user) return;
  const parsed = talkStartRequestSchema.safeParse(await readJsonBody(req).catch(() => undefined));
  if (!parsed.success) {
    sendJson(res, 400, { error: "Malformed request." });
    return;
  }
  const topic = talkTopicById(parsed.data.topic);
  const words = knownWords(config.db, user.id);
  await respondWithTalkStream(req, res, (signal) =>
    streamTalkReply({ topic, knownWords: words, history: [], signal }),
  );
}

function talkTurnBudget(
  config: AppConfig,
  res: ServerResponse,
  user: { id: number },
  topicId: TalkTopicId,
) {
  const now = new Date();
  if (!talkTurnAllowed(user.id, now)) {
    sendJson(res, 429, { error: "You've reached today's limit for Talk." });
    return null;
  }
  recordTalkTurn(user.id, now);
  return { topic: talkTopicById(topicId), words: knownWords(config.db, user.id) };
}

async function handleTalkReply(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const user = await requireTalkUser(config, req, res);
  if (!user) return;
  const parsed = talkReplyRequestSchema.safeParse(await readJsonBody(req).catch(() => undefined));
  if (!parsed.success) {
    sendJson(res, 400, { error: "Malformed request." });
    return;
  }
  const { topic: topicId, history, message } = parsed.data;
  const lines = [...history.map((turn) => turn.text), message];
  if (!talkHistoryValid(lines)) {
    sendJson(res, 400, { error: "That talk has gone past its limit." });
    return;
  }
  const budget = talkTurnBudget(config, res, user, topicId);
  if (!budget) return;
  await respondWithTalkStream(req, res, (signal) =>
    streamTalkReply({ topic: budget.topic, knownWords: budget.words, history, message, signal }),
  );
}

async function handleTalkReview(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const user = await requireTalkUser(config, req, res);
  if (!user) return;
  const parsed = talkReviewRequestSchema.safeParse(await readJsonBody(req).catch(() => undefined));
  if (!parsed.success) {
    sendJson(res, 400, { error: "Malformed request." });
    return;
  }
  const { topic: topicId, history } = parsed.data;
  const userLines = history.filter((turn) => turn.role === "user").length;
  if (
    !talkHistoryValid(history.map((turn) => turn.text)) ||
    userLines < TALK_REVIEW_MIN_USER_LINES
  ) {
    sendJson(res, 400, { error: "That talk can't be reviewed yet." });
    return;
  }
  const budget = talkTurnBudget(config, res, user, topicId);
  if (!budget) return;
  const outcome = await talkReview({ topic: budget.topic, knownWords: budget.words, history });
  if (outcome.kind === "error") {
    sendJson(res, 502, { error: "Something went wrong preparing your review." });
    return;
  }
  sendJson(res, 200, outcome.review);
}

async function handleTalkTranscribe(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  if (rejectCrossOrigin(req, res)) return;
  const user = await requireUser(config, req, res);
  if (!user) return;
  const url = whisperUrl();
  if (url === undefined) {
    sendJson(res, 404, { error: "Talk transcription is not set up on this server." });
    return;
  }
  let bytes: Buffer;
  try {
    bytes = await readBodyBytes(req, MAX_CLIP_BYTES);
  } catch (error) {
    if (error instanceof Error && error.message === "body too large") {
      sendJson(res, 413, { error: "That clip is too large." });
      return;
    }
    throw error;
  }
  const result = await transcribe({
    url,
    bytes,
    contentType: req.headers["content-type"] ?? "application/octet-stream",
  });
  if (!result.ok) {
    sendJson(res, 502, { error: "Could not reach the voice service." });
    return;
  }
  sendJson(res, 200, { text: result.text } satisfies TalkTranscribeResponse);
}

async function handleLogout(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  if (rejectCrossOrigin(req, res)) return;
  const sessionId = parseCookies(req.headers.cookie).get(SESSION_COOKIE);
  if (sessionId) await invalidateSession(config.db, sessionId);
  sendJson(
    res,
    200,
    { redirectTo: "/login" },
    { "set-cookie": clearedSessionCookieHeader(SESSION_COOKIE) },
  );
}

async function sendIndex(
  config: AppConfig,
  req: IncomingMessage,
  res: ServerResponse,
  extraHeaders: Record<string, string> = {},
) {
  const template = await readFile(join(config.clientDir, "index.html"), "utf8");
  const html = renderIndex(template, themeOf(parseCookies(req.headers.cookie)));
  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    ...extraHeaders,
  });
  res.end(html);
}

async function handlePost(config: AppConfig, req: IncomingMessage, res: ServerResponse, url: URL) {
  if (url.pathname === "/api/login") {
    await handleLogin(config, req, res, url);
    return;
  }
  if (url.pathname === "/api/theme") {
    await handleTheme(req, res);
    return;
  }
  if (url.pathname === "/api/study/rate") {
    await handleRate(config, req, res);
    return;
  }
  if (url.pathname === "/api/talk/start") {
    await handleTalkStart(config, req, res);
    return;
  }
  if (url.pathname === "/api/talk/reply") {
    await handleTalkReply(config, req, res);
    return;
  }
  if (url.pathname === "/api/talk/transcribe") {
    await handleTalkTranscribe(config, req, res);
    return;
  }
  if (url.pathname === "/api/talk/review") {
    await handleTalkReview(config, req, res);
    return;
  }
  if (url.pathname === "/api/talk/speech") {
    await handleTalkSpeech(config, req, res);
    return;
  }
  if (url.pathname === "/logout") {
    await handleLogout(config, req, res);
    return;
  }
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("Not found");
}

function sendAsset(res: ServerResponse, req: IncomingMessage, asset: Asset) {
  const cacheControl = asset.immutable ? "public, max-age=31536000, immutable" : "no-cache";
  const range = parseRange(req.headers.range, asset.body.length);
  if (!range) {
    res.writeHead(200, { "content-type": asset.type, "cache-control": cacheControl });
    res.end(asset.body);
    return;
  }
  res.writeHead(206, {
    "content-type": asset.type,
    "cache-control": cacheControl,
    "accept-ranges": "bytes",
    "content-range": `bytes ${range.start}-${range.end}/${asset.body.length}`,
    "content-length": String(range.end - range.start + 1),
  });
  res.end(asset.body.subarray(range.start, range.end + 1));
}

async function handleGetApi(
  config: AppConfig,
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<boolean> {
  if (url.pathname === "/api/map") {
    await handleMap(config, req, res);
    return true;
  }
  if (url.pathname === "/api/study") {
    await handleStudy(config, req, res);
    return true;
  }
  if (url.pathname === "/api/stats") {
    await handleStats(config, req, res);
    return true;
  }
  if (url.pathname === "/api/practice") {
    await handlePractice(config, req, res);
    return true;
  }
  if (url.pathname === "/api/talk/config") {
    await handleTalkConfig(config, req, res);
    return true;
  }
  return false;
}

export async function handle(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (req.method === "POST") {
    await handlePost(config, req, res, url);
    return;
  }
  if (req.method === "GET" && (await handleGetApi(config, req, res, url))) {
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }

  const asset = await readAsset(config.clientDir, url.pathname);
  if (asset) {
    sendAsset(res, req, asset);
    return;
  }

  if (url.pathname.startsWith("/audio/")) {
    sendText(res, 404, "Not found");
    return;
  }

  const { user, staleCookie } = await currentUser(config.db, req);
  const clearHeader: Record<string, string> = staleCookie
    ? { "set-cookie": clearedSessionCookieHeader(SESSION_COOKIE) }
    : {};
  const redirectTo = routeForSession(url.pathname, url.search, user !== null);
  if (redirectTo) {
    res.writeHead(303, { location: redirectTo, "cache-control": "no-store", ...clearHeader });
    res.end();
    return;
  }
  await sendIndex(config, req, res, clearHeader);
}

function sendText(res: ServerResponse, status: number, text: string) {
  if (!res.headersSent) res.writeHead(status, { "content-type": "text/plain; charset=utf-8" });
  res.end(text);
}

export function requestListener(config: AppConfig, report: ErrorReporter): RequestListener {
  return (req, res) => {
    if (!URL.canParse(req.url ?? "/", "http://localhost")) {
      sendText(res, 400, "Bad request");
      return;
    }
    handle(config, req, res).catch((error: unknown) => {
      console.error(error);
      sendText(res, 500, "Internal error");
      report(error, req.method ?? "", new URL(req.url ?? "/", "http://localhost").pathname);
    });
  };
}
