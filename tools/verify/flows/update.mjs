import { cp, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { connect } from "../../../src/server/db/connect.ts";
import { first } from "../../../src/server/db/rows.ts";
import { reviewLogs, users } from "../../../src/server/db/schema.ts";
import { nextQueueItem, recordReview } from "../../../src/server/queue.ts";
import { Rating } from "../../../src/server/scheduler.ts";
import {
  ASKING,
  assertTrue,
  CALL,
  click,
  ensureTheme,
  FAKE_KEY,
  openTalk,
  present,
  THEMES,
  waitForPresent,
  waitForStatus,
  withCallApp,
} from "../lib/call.mjs";
import { sleep, waitFor } from "../lib/cdp.mjs";
import { clearDevice, fitsScreen, notCovered, onScreen, setDevice } from "../lib/devices.mjs";

const UPDATE_USER = { username: "verify-update-user", password: "verify-update-pass-123" };
const CARDS_ALREADY_STUDIED = 4;
const MOVE_LIMIT_MS = 3000;
const WATCH_MS = 2600;
const UNTOUCHED_MS = 5000;
const ANSWER_LIMIT_MS = 15_000;
const FAILED = '[data-testid="load-failed"]';
const TRY_AGAIN = '[data-testid="try-again"]';
const HTML = "text/html; charset=utf-8";
const JSON_TYPE = "application/json; charset=utf-8";

const PAGES = [
  { path: "/", api: "/api/map", shows: "Course map" },
  { path: "/study", api: "/api/study", shows: "Show answer" },
  { path: "/practice", api: "/api/practice", shows: "Show answer" },
  { path: "/stats", api: "/api/stats", shows: "Your progress" },
];
const [MAP] = PAGES;

const SIZES = [
  { width: 320, height: 568 },
  { width: 390, height: 844, shoot: true },
  { width: 844, height: 390 },
  { width: 820, height: 1180 },
  { width: 1180, height: 820, shoot: true },
];

async function createStudiedUser(dataDir) {
  const db = connect(join(dataDir, "app.db"));
  const passwordHash = await hashPassword(UPDATE_USER.password);
  const values = {
    username: UPDATE_USER.username,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  const { id } = first(db.insert(users).values(values).returning().all());
  for (let i = 0; i < CARDS_ALREADY_STUDIED; i++) {
    recordReview(db, id, nextQueueItem(db, id).cardId, Rating.Easy);
  }
  return () => db.select().from(reviewLogs).where(eq(reviewLogs.userId, id)).all().length;
}

function fulfil(status, type, body) {
  return (cdp, requestId) =>
    cdp.send("Fetch.fulfillRequest", {
      requestId,
      responseCode: status,
      responseHeaders: [{ name: "content-type", value: type }],
      body: Buffer.from(body).toString("base64"),
    });
}

function noNetwork(cdp, requestId) {
  return cdp.send("Fetch.failRequest", { requestId, errorReason: "InternetDisconnected" });
}

function heldAnswer() {
  const { promise, resolve } = Promise.withResolvers();
  const answer = async (cdp, requestId) => {
    await promise;
    await cdp.send("Fetch.continueRequest", { requestId });
  };
  return { answer, release: resolve };
}

async function whileAnswering(cdp, pattern, answer, body) {
  const stop = cdp.on("Fetch.requestPaused", ({ requestId }) => {
    answer(cdp, requestId).catch(() => {});
  });
  await cdp.send("Fetch.enable", { patterns: [pattern] });
  try {
    return await body();
  } finally {
    stop();
    await cdp.send("Fetch.disable");
  }
}

function mainText(cdp) {
  return cdp.evalExpr(`document.querySelector("main")?.innerText ?? ""`).catch(() => "");
}

function waitForText(cdp, text, label, timeoutMs = 10_000) {
  return waitFor(async () => (await mainText(cdp)).includes(text), { label, timeoutMs });
}

function pressText(cdp, text) {
  return cdp.clickOn(
    `[...document.querySelectorAll("main button")].find((b) => b.innerText.includes("${text}"))`,
  );
}

function goTo(cdp, path) {
  return click(cdp, `header a[href="${path}"]`);
}

async function comeToFront(cdp) {
  await cdp.evalExpr(`(() => {
    const show = (value) => {
      Object.defineProperty(document, "visibilityState", { value, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    show("hidden");
    show("visible");
  })()`);
}

function pageIsAt(cdp) {
  return cdp
    .evalExpr(
      `location.pathname + " " + document.querySelector('script[src^="/assets/"]')?.getAttribute("src")`,
    )
    .catch(() => null);
}

async function deploy(app) {
  app.versions += 1;
  const indexPath = join(app.clientDir, "index.html");
  const html = await readFile(indexPath, "utf8");
  const [, old] = html.match(/"\/assets\/([^"]+\.js)"/);
  const next = `index-verify${app.versions}.js`;
  await rename(join(app.clientDir, "assets", old), join(app.clientDir, "assets", next));
  await writeFile(indexPath, html.replace(old, next));
  return `/assets/${next}`;
}

async function assertMoved({ cdp }, script, path, label) {
  const start = Date.now();
  await waitFor(async () => (await pageIsAt(cdp)) === `${path} ${script}`, {
    label: `${label}: the page runs ${script} at ${path}`,
    timeoutMs: MOVE_LIMIT_MS,
    intervalMs: 50,
  });
  const ms = Date.now() - start;
  await waitForPresent(cdp, "main h1, main p", `${label}: the page is drawn again`);
  return `${ms} ms`;
}

async function assertStays({ cdp, app }, label, ms = WATCH_MS) {
  const before = { at: await pageIsAt(cdp), loads: app.loads };
  await sleep(ms);
  const after = { at: await pageIsAt(cdp), loads: app.loads };
  assertTrue(
    before.at === after.at && before.loads === after.loads,
    `${label}: the page loaded itself`,
    { before, after },
  );
}

async function assertFailedLine(cdp, label, timeoutMs = 5000) {
  await waitForPresent(cdp, FAILED, `${label}: the line that the page could not load`, timeoutMs);
  const text = await mainText(cdp);
  assertTrue(!text.includes("Loading…"), `${label}: still shows Loading…`, text);
  assertTrue(await present(cdp, TRY_AGAIN), `${label}: no Try again button`, text);
  const errors = await cdp.evalExpr("callProbe.errors");
  assertTrue(errors.length === 0, `${label}: the page threw`, errors);
}

async function assertTryAgainRecovers(cdp, page, label) {
  await click(cdp, TRY_AGAIN);
  await waitForText(cdp, page.shows, `${label}: Try again brings the page back`);
  assertTrue(!(await present(cdp, FAILED)), `${label}: the line is still there`, null);
}

async function checkFailedLoad(context, page, name, answer) {
  const { cdp, app, log } = context;
  const label = `${page.path} with ${page.api} ${name}`;
  await whileAnswering(cdp, { urlPattern: `${app.base}${page.api}` }, answer, async () => {
    await cdp.navigate(`${app.base}${page.path}`);
    await assertFailedLine(cdp, label);
  });
  await assertTryAgainRecovers(cdp, page, label);
  await log(`point 6: ${label}: the line and Try again, which brings the page back`);
}

async function shootMapWithoutItsAddress({ cdp, app, shot }, answer) {
  await setDevice(cdp, { width: 390, height: 844 });
  await whileAnswering(cdp, { urlPattern: `${app.base}${MAP.api}` }, answer, async () => {
    await cdp.navigate(`${app.base}${MAP.path}`);
    await waitFor(async () => (await mainText(cdp)) !== "", { label: "the map page is drawn" });
    await sleep(WATCH_MS);
    await shot("01-map-address-gone-390x844");
  });
  await clearDevice(cdp);
}

async function checkFailedLoads(context) {
  const { cdp, app, log } = context;
  const gone = fulfil(404, JSON_TYPE, `{"error":"Not found"}`);
  const webPage = fulfil(200, HTML, await readFile(join(app.clientDir, "index.html"), "utf8"));
  await shootMapWithoutItsAddress(context, gone);
  for (const page of PAGES) {
    await checkFailedLoad(context, page, "answering 404", gone);
    await checkFailedLoad(context, page, "answering a web page", webPage);
    await checkFailedLoad(context, page, "without a network", noNetwork);
    await checkFailedLoad(context, page, "answering another shape", fulfil(200, JSON_TYPE, "{}"));
  }

  const pattern = { urlPattern: `${app.base}${MAP.api}` };
  await whileAnswering(cdp, pattern, gone, async () => {
    await goTo(cdp, MAP.path);
    await assertFailedLine(cdp, "map opened from another page");
  });
  const held = heldAnswer();
  await whileAnswering(cdp, pattern, held.answer, async () => {
    await click(cdp, TRY_AGAIN);
    await waitForText(cdp, "Loading…", "Try again shows Loading… while it waits");
    await assertFailedLine(cdp, "map without any answer", ANSWER_LIMIT_MS + 3000);
    held.release();
  });
  await assertTryAgainRecovers(cdp, MAP, "map without any answer");
  await log("point 6: an address that never answers ends in the line too, after 15 s");

  await whileAnswering(cdp, pattern, gone, async () => {
    await comeToFront(cdp);
    await sleep(1000);
    const text = await mainText(cdp);
    assertTrue(text.includes(MAP.shows), "a failed refresh took the shown map away", text);
  });
  await log("point 6: what is already on the page stays when a later load fails");
}

async function checkLineFits(context) {
  const { cdp, app, log, shot } = context;
  const gone = fulfil(404, JSON_TYPE, `{"error":"Not found"}`);
  await whileAnswering(cdp, { urlPattern: `${app.base}${MAP.api}` }, gone, async () => {
    await cdp.navigate(`${app.base}${MAP.path}`);
    await assertFailedLine(cdp, "map for the size check");
    for (const theme of THEMES) {
      await ensureTheme(cdp, theme);
      for (const size of SIZES) {
        await setDevice(cdp, size);
        await sleep(200);
        const label = `${size.width}x${size.height} ${theme}`;
        const checks = [
          await fitsScreen(cdp, size.width),
          await onScreen(cdp, `${FAILED} p`, size.width, size.height),
          await onScreen(cdp, TRY_AGAIN, size.width, size.height),
          await notCovered(cdp, TRY_AGAIN),
        ];
        for (const { ok, detail } of checks) assertTrue(ok, `${label}: does not fit`, detail);
        const button = await cdp.evalExpr(`(() => {
          const { width, height } = document.querySelector('${TRY_AGAIN}').getBoundingClientRect();
          return { width, height };
        })()`);
        assertTrue(button.width >= 44 && button.height >= 44, `${label}: small button`, button);
        await log(`point 7: ${label}: fits, button ${button.width}x${button.height}`);
        if (size.shoot) await shot(`02-line-${size.width}x${size.height}-${theme}`);
      }
    }
    await ensureTheme(cdp, "light");
    await clearDevice(cdp);
  });
  await assertTryAgainRecovers(cdp, MAP, "map after the size check");
}

async function checkSameVersion(context) {
  const { cdp, app, log } = context;
  const asked = () => app.requests.filter((url) => url === `${app.base}/`).length;

  const untouched = asked();
  await assertStays(context, "an untouched page", UNTOUCHED_MS);
  assertTrue(asked() === untouched, "an untouched page asked for the version", app.requests);
  await log(`point 4: an untouched page asked nothing in ${UNTOUCHED_MS} ms`);

  await comeToFront(cdp);
  await assertStays(context, "the same version, coming to the front");
  assertTrue(asked() === untouched + 1, "coming to the front asks once", asked() - untouched);
  await goTo(cdp, "/stats");
  await waitForText(cdp, "Your progress", "Stats is shown");
  await assertStays(context, "the same version, another page");
  assertTrue(asked() === untouched + 2, "another page asks once", asked() - untouched);
  await log("point 4: the same version reloads nothing, on the front and on another page");
}

async function checkMoves(context) {
  const { cdp, app, log } = context;
  const second = await deploy(app);
  await comeToFront(cdp);
  const onFront = await assertMoved(context, second, "/stats", "coming to the front");
  await log(`point 1: coming to the front loads the new version at /stats in ${onFront}`);

  const third = await deploy(app);
  await goTo(cdp, "/study");
  const onNavigation = await assertMoved(context, third, "/study", "going to another page");
  await log(`point 1: going to Study loads the new version at /study in ${onNavigation}`);
}

async function revealAnswer(cdp) {
  await waitForText(cdp, "Show answer", "a card face down");
  await pressText(cdp, "Show answer");
  await waitForText(cdp, "Again", "the answer is shown");
}

async function checkStudyHolds(context, reviewCount) {
  const { cdp, app, log } = context;
  const rateAddress = { urlPattern: `${app.base}/api/study/rate` };
  const versionQuestion = { urlPattern: `${app.base}/`, resourceType: "Fetch" };

  await revealAnswer(cdp);
  const fourth = await deploy(app);
  await comeToFront(cdp);
  await assertStays(context, "an answer that is shown");
  assertTrue((await mainText(cdp)).includes("Again"), "the shown answer is gone", null);
  const afterAnswer = heldAnswer();
  await whileAnswering(cdp, rateAddress, afterAnswer.answer, async () => {
    await pressText(cdp, "Good");
    await assertStays(context, "a rating on its way");
    afterAnswer.release();
    const moved = await assertMoved(context, fourth, "/study", "after the rating");
    await log(`point 2: a shown answer and its rating hold it; then it moves in ${moved}`);
  });

  await revealAnswer(cdp);
  const fifth = await deploy(app);
  const reviews = reviewCount();
  const leaving = heldAnswer();
  await whileAnswering(cdp, rateAddress, leaving.answer, async () => {
    await pressText(cdp, "Good");
    await goTo(cdp, "/");
    await waitForText(cdp, MAP.shows, "the map, while the rating is on its way");
    await assertStays(context, "a rating on its way after leaving Study");
    leaving.release();
    await assertMoved(context, fifth, "/", "after the rating left behind");
  });
  assertTrue(reviewCount() === reviews + 1, "the rating was lost", reviewCount() - reviews);
  await log("point 2: a rating still on its way after leaving Study is kept, then it moves");

  await goTo(cdp, "/study");
  await revealAnswer(cdp);
  const sixth = await deploy(app);
  await comeToFront(cdp);
  await assertStays(context, "an answer that is shown, before the network goes");
  await whileAnswering(cdp, versionQuestion, noNetwork, async () => {
    await pressText(cdp, "Good");
    await waitForText(cdp, "Show answer", "the next card");
    await assertStays(context, "no network when the wait is over");
  });
  await comeToFront(cdp);
  await assertMoved(context, sixth, "/study", "the network is back");
  await log("point 2: it asks again after waiting, so it never reloads without a network");
}

async function checkPracticeHolds(context) {
  const { cdp, app, log } = context;
  await goTo(cdp, "/practice");
  await waitForText(cdp, "Show answer", "a practice round");
  await pressText(cdp, "Show answer");
  await waitForText(cdp, "Again soon", "the practice card is turned");
  const round = await mainText(cdp);
  const decksAsked = app.requests.filter((url) => url.endsWith("/api/practice")).length;
  const next = await deploy(app);
  await comeToFront(cdp);
  await assertStays(context, "a running practice round");
  assertTrue((await mainText(cdp)) === round, "the practice round changed", await mainText(cdp));
  assertTrue(
    app.requests.filter((url) => url.endsWith("/api/practice")).length === decksAsked,
    "coming to the front fetched the practice cards again",
    null,
  );
  await goTo(cdp, "/stats");
  const moved = await assertMoved(context, next, "/stats", "leaving Practice");
  await log(`point 2: a practice round holds it; leaving Practice moves in ${moved}`);

  const later = await deploy(app);
  await goTo(cdp, "/practice");
  const arrived = await assertMoved(context, later, "/practice", "going to Practice");
  await log(`point 1: going to Practice loads the new version at /practice in ${arrived}`);
}

async function checkCallHolds(context, standIn) {
  const { cdp, app, log } = context;
  await openTalk(cdp, app.base);
  await cdp.evalExpr("void (callProbe.hideAddresses = callProbe.holdMicrophone = true)");
  await click(cdp, CALL.start);
  await waitForStatus(cdp, ASKING);
  const next = await deploy(app);
  await comeToFront(cdp);
  await assertStays(context, "an unanswered microphone question");
  await cdp.evalExpr("callProbe.answerMicrophone()");
  await waitForStatus(cdp, "Connecting…");
  await comeToFront(cdp);
  await assertStays(context, "a call that connects");
  await waitForStatus(cdp, "Connecting…");
  await cdp.evalExpr("callProbe.showAddresses()");
  await waitForStatus(cdp, "Speaking");
  await comeToFront(cdp);
  await assertStays(context, "a live call");
  assertTrue(await present(cdp, CALL.hangup), "the live call is gone", null);
  const versionQuestion = { urlPattern: `${app.base}/`, resourceType: "Fetch" };
  await whileAnswering(cdp, versionQuestion, noNetwork, async () => {
    await comeToFront(cdp);
    await assertStays(context, "a live call, without a network");
  });
  await click(cdp, CALL.hangup);
  const moved = await assertMoved(context, next, "/talk", "after the call");
  const events = await standIn.partner("events()");
  assertTrue(
    events.some((event) => event.type === "session.close"),
    "the call was cut off before its goodbye",
    events,
  );
  await log(`point 2: a call holds it, asking, connecting and live; hanging up moves in ${moved}`);
}

async function checkNoLoop(context) {
  const { cdp, app, log } = context;
  const html = await readFile(join(app.clientDir, "index.html"), "utf8");
  const other = html.replace(/\/assets\/[^"]+\.js/, "/assets/index-never-served.js");
  const versionQuestion = { urlPattern: `${app.base}/`, resourceType: "Fetch" };
  const before = app.loads;
  await whileAnswering(cdp, versionQuestion, fulfil(200, HTML, other), async () => {
    await comeToFront(cdp);
    await waitFor(() => app.loads === before + 1, { label: "the one reload", timeoutMs: 3000 });
    await waitForPresent(cdp, CALL.start, "Talk is drawn again");
    await comeToFront(cdp);
    await assertStays(context, "a difference that stays, on the front");
    await goTo(cdp, "/stats");
    await assertStays(context, "a difference that stays, on another page");
  });
  assertTrue(app.loads === before + 1, "more than one reload", app.loads - before);
  await log("point 3: a difference that survives the reload causes exactly one reload");

  const next = await deploy(app);
  await comeToFront(cdp);
  await assertMoved(context, next, "/stats", "the version after that");
  await log("point 3: the version after that is loaded again");
}

async function checkSignedOutStillLeadsToLogin({ cdp, log }) {
  await cdp.send("Network.clearBrowserCookies");
  await goTo(cdp, "/");
  await waitFor(() => cdp.evalExpr(`location.pathname === "/login"`).catch(() => false), {
    label: "an answer of 401 leads to the login page",
  });
  await log("point 6: an answer of 401 still leads to the login page");
}

export async function run(context) {
  const { cdp, repoRoot, dataDir } = context;
  const clientDir = await mkdtemp(join(tmpdir(), "learn-japanese-client-"));
  try {
    await cp(join(repoRoot, "build/client"), clientDir, { recursive: true });
    const reviewCount = await createStudiedUser(dataDir);
    const served = { ...context, user: UPDATE_USER, serverEnv: { CLIENT_DIR: clientDir } };
    await withCallApp(served, FAKE_KEY, async ({ base, standIn }) => {
      const app = { base, clientDir, versions: 0, loads: 0, requests: [] };
      const step = { ...context, app };
      cdp.on("Page.loadEventFired", () => {
        app.loads += 1;
      });
      cdp.on("Network.requestWillBeSent", ({ request }) => app.requests.push(request.url));
      await cdp.send("Network.enable");

      await checkFailedLoads(step);
      await checkLineFits(step);
      await checkSameVersion(step);
      await checkMoves(step);
      await checkStudyHolds(step, reviewCount);
      await checkPracticeHolds(step);
      await checkCallHolds(step, standIn);
      await checkNoLoop(step);
      await checkSignedOutStillLeadsToLogin(step);
    });
  } finally {
    await rm(clientDir, { recursive: true, force: true });
  }
}
