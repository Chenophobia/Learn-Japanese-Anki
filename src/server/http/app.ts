import { readFile } from "node:fs/promises";
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import { join } from "node:path";
import { Rating } from "ts-fsrs";
import { z } from "zod/mini";
import type { MapData, PracticeData, StatsData, StudyData } from "../../shared/api.ts";
import { type CallAnswer, type CallFailure, callRequestSchema } from "../../shared/call.ts";
import { parseCardFaces } from "../../shared/cards.ts";
import { browserMessageSchema } from "../../shared/numbers.ts";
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
import { openCall, studiedWords } from "../call.ts";
import type { Db } from "../db/connect.ts";
import { type Numbers, partOf } from "../numbers.ts";
import { practiceCards, practiceTopics } from "../practice.ts";
import { chapterProgress } from "../progress.ts";
import { currentUnitId, nextDueTime, nextQueueItem, queueCounts, recordReview } from "../queue.ts";
import { previewRatings } from "../scheduler.ts";
import { userStats } from "../stats.ts";
import { utcDayStart } from "../utc-day.ts";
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

type AppConfig = { clientDir: string; db: Db; numbers: Numbers };

const MAX_BODY_BYTES = 8192;
const MAX_CALL_BODY_BYTES = 65_536;

const CALL_FAILURE_STATUS: Record<CallFailure, number> = {
  "no-key": 503,
  "no-credit": 402,
  unavailable: 502,
};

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

async function readJsonBody(req: IncomingMessage, maxBytes = MAX_BODY_BYTES): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    if (!Buffer.isBuffer(chunk)) throw new Error("request body is not bytes");
    size += chunk.length;
    if (size > maxBytes) throw new Error("body too large");
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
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

async function handleTheme(_config: AppConfig, req: IncomingMessage, res: ServerResponse) {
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

async function handleCall(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  if (rejectCrossOrigin(req, res)) return;
  const user = await requireUser(config, req, res);
  if (!user) return;
  const body = await readJsonBody(req, MAX_CALL_BODY_BYTES).catch(() => undefined);
  const offer = callRequestSchema.safeParse(body);
  if (!offer.success) {
    sendJson(res, 400, { error: "Malformed request." });
    return;
  }
  const outcome = await openCall(offer.data.sdp, studiedWords(config.db, user.id));
  if (outcome.kind === "answer") {
    sendJson(res, 200, { sdp: outcome.sdp } satisfies CallAnswer);
    return;
  }
  sendJson(res, CALL_FAILURE_STATUS[outcome.kind], { error: outcome.kind });
}

async function handleNumbers(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  if (rejectCrossOrigin(req, res)) return;
  const user = await requireUser(config, req, res);
  if (!user) return;
  const parsed = browserMessageSchema.safeParse(await readJsonBody(req).catch(() => undefined));
  if (!parsed.success) {
    sendJson(res, 400, { error: "Malformed request." });
    return;
  }
  const message = parsed.data;
  if (message.kind === "page") config.numbers.pageShown(message.page, message.seconds);
  else config.numbers.browserFault(message.page);
  res.writeHead(204).end();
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

const API_GET_ROUTES = new Map([
  ["/api/map", handleMap],
  ["/api/study", handleStudy],
  ["/api/stats", handleStats],
  ["/api/practice", handlePractice],
]);

const POST_ROUTES = new Map([
  ["/api/login", handleLogin],
  ["/api/theme", handleTheme],
  ["/api/study/rate", handleRate],
  ["/api/talk/call", handleCall],
  ["/api/numbers", handleNumbers],
  ["/logout", handleLogout],
]);

export async function handle(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (req.method === "POST") {
    const route = POST_ROUTES.get(url.pathname);
    if (route) await route(config, req, res, url);
    else sendText(res, 404, "Not found");
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendText(res, 404, "Not found");
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    const route = API_GET_ROUTES.get(url.pathname);
    if (route) await route(config, req, res);
    else sendJson(res, 404, { error: "Not found" });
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

function countAnswer(numbers: Numbers, req: IncomingMessage, res: ServerResponse, url: URL | null) {
  const started = performance.now();
  const part = url ? partOf(req.method ?? "", url.pathname) : "other";
  if (part === null) return;
  res.once("finish", () => {
    numbers.answered(part, res.statusCode, (performance.now() - started) / 1000);
  });
}

export function requestListener(config: AppConfig, report: ErrorReporter): RequestListener {
  return (req, res) => {
    const url = URL.parse(req.url ?? "/", "http://localhost");
    countAnswer(config.numbers, req, res, url);
    if (!url) {
      sendText(res, 400, "Bad request");
      return;
    }
    handle(config, req, res).catch((error: unknown) => {
      console.error(error);
      sendText(res, 500, "Internal error");
      report(error, req.method ?? "", url.pathname);
    });
  };
}
