import { join } from "node:path";
import { eq } from "drizzle-orm";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { connect } from "../../../src/server/db/connect.ts";
import { reviewLogs, userCards, users } from "../../../src/server/db/schema.ts";
import { nextQueueItem, recordReview } from "../../../src/server/queue.ts";
import { Rating } from "../../../src/server/scheduler.ts";
import { waitFor } from "../lib/cdp.mjs";

const PRACTICE_USER = { username: "verify-practice-user", password: "verify-practice-pass-123" };

async function ensurePracticeUser(dataDir) {
  const db = connect(join(dataDir, "app.db"));
  const [existing] = db
    .select()
    .from(users)
    .where(eq(users.username, PRACTICE_USER.username))
    .all();
  if (existing) return;
  db.insert(users)
    .values({
      username: PRACTICE_USER.username,
      passwordHash: await hashPassword(PRACTICE_USER.password),
      createdAt: new Date().toISOString(),
    })
    .run();
}

function setReactValue(selector, value) {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
  })()`;
}

function pathOf(cdp) {
  return cdp.evalExpr("location.pathname");
}

async function signInAndGoToPractice(cdp, baseUrl, user) {
  await cdp.navigate(`${baseUrl}/login`);
  await cdp.evalExpr(setReactValue('input[name="username"]', user.username));
  await cdp.evalExpr(setReactValue('input[name="password"]', user.password));
  await cdp.evalExpr(`document.querySelector("form").requestSubmit()`);
  await waitFor(async () => ((await pathOf(cdp)) === "/" ? true : null), {
    label: "signed in, landed on /",
  });
  await cdp.navigate(`${baseUrl}/practice`);
  await waitFor(async () => ((await pathOf(cdp)) === "/practice" ? true : null), {
    label: "navigated to /practice",
  });
}

async function assertNoPracticeYet(cdp, log, shot) {
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("Nothing to practice yet")`), {
    label: "empty-state message shown for a fresh user",
  });
  const hasStudyLink = await cdp.evalExpr(`!!document.querySelector('a[href="/study"]')`);
  if (!hasStudyLink) throw new Error("empty state is missing a link to /study");
  await log('step 1: a fresh user sees "Nothing to practice yet" with a link to /study');
  await shot("01-empty-state");
}

function learnThreeCards(dataDir, username) {
  const db = connect(join(dataDir, "app.db"));
  const [dbUser] = db.select().from(users).where(eq(users.username, username)).all();
  const learned = [];
  for (let i = 0; i < 3; i++) {
    const item = nextQueueItem(db, dbUser.id);
    if (!item) throw new Error("ran out of queue items while learning cards for the verify user");
    recordReview(db, dbUser.id, item.cardId, Rating.Good);
    learned.push(item.cardId);
  }
  return { db, learned };
}

function tableCounts(db) {
  return {
    userCards: db.select().from(userCards).all().length,
    reviewLogs: db.select().from(reviewLogs).all().length,
  };
}

async function assertFilteredToLearnedCards(cdp, log, shot, learnedCount) {
  await cdp.evalExpr(`location.reload()`);
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("in this selection")`), {
    label: "practice page reloaded with learned cards",
  });
  const count = await waitFor(
    () =>
      cdp.evalExpr(`
        (() => {
          const m = document.body.innerText.match(/(\\d+) cards? in this selection/);
          return m ? Number(m[1]) : null;
        })()
      `),
    { label: "selection count rendered" },
  );
  if (count !== learnedCount) {
    throw new Error(`expected ${learnedCount} cards in the selection, got ${count}`);
  }
  await log(
    `step 2: after rating ${learnedCount} cards in Study, Practice shows exactly ${count} of them`,
  );
  await shot("02-filtered-to-learned");
}

function frontText(cdp) {
  return cdp.evalExpr(
    `document.querySelector(".text-8xl, .text-5xl, .text-3xl")?.textContent.trim() ?? null`,
  );
}

async function clickShowAnswer(cdp) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Show answer"))?.click()`,
  );
}

async function clickNext(cdp) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.trim().startsWith("Next"))?.click()`,
  );
}

async function clickAgainSoon(cdp) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === "Again soon")?.click()`,
  );
}

async function waitUntilTurned(cdp, label) {
  await waitFor(
    async () =>
      (await cdp.evalExpr(`document.body.innerText.includes("Again soon")`)) ? true : null,
    { label },
  );
}

async function waitUntilFaceDown(cdp, label) {
  await waitFor(
    async () =>
      (await cdp.evalExpr(`document.body.innerText.includes("Show answer")`)) ? true : null,
    { label },
  );
}

async function turnAndAdvance(cdp) {
  await clickShowAnswer(cdp);
  await waitUntilTurned(cdp, "card turned, Next/Again soon shown");
  const front = await frontText(cdp);
  await clickNext(cdp);
  await waitUntilFaceDown(cdp, "next card arrives face down");
  return front;
}

async function assertCyclesWithoutRepeat(cdp, log, shot, learnedCount) {
  const seenFronts = [];
  for (let i = 0; i < learnedCount * 2 + 1; i++) {
    seenFronts.push(await turnAndAdvance(cdp));
  }
  const distinct = new Set(seenFronts);
  if (distinct.size !== learnedCount) {
    throw new Error(
      `expected ${learnedCount} distinct cards across a full cycle, saw ${JSON.stringify(seenFronts)}`,
    );
  }
  for (let i = 1; i < seenFronts.length; i++) {
    if (seenFronts[i] === seenFronts[i - 1]) {
      throw new Error(
        `same card shown twice in a row at position ${i}: ${JSON.stringify(seenFronts)}`,
      );
    }
  }
  await log(
    `step 3: practice cycled through all ${distinct.size} learned cards more than once, in shuffled order, with no immediate repeat (${JSON.stringify(seenFronts)})`,
  );
  await shot("03-cycled");
}

async function assertAgainSoonReturnsWithinSix(cdp, log) {
  await clickShowAnswer(cdp);
  await waitUntilTurned(cdp, "card turned before again-soon test");
  const deferred = await frontText(cdp);
  await clickAgainSoon(cdp);
  await waitUntilFaceDown(cdp, "a different card arrives after again-soon");

  let seenAgain = false;
  for (let i = 0; i < 6; i++) {
    const front = await turnAndAdvance(cdp);
    if (front === deferred) {
      seenAgain = true;
      break;
    }
  }
  if (!seenAgain)
    throw new Error(`"${deferred}" did not reappear within six turns after Again soon`);
  await log(`step 4: "Again soon" on "${deferred}" brought it back within six turns`);
}

async function assertFilters(cdp, log, shot) {
  const labels = await cdp.evalExpr(
    `[...document.querySelectorAll("fieldset button")].map((b) => b.textContent.trim())`,
  );
  if (JSON.stringify(labels) !== JSON.stringify(["All", "Kana", "Kanji", "Vocab", "Grammar"])) {
    throw new Error(`filter labels not All/Kana/Kanji/Vocab/Grammar: ${labels.join(",")}`);
  }
  const disabled = await cdp.evalExpr(
    `[...document.querySelectorAll("fieldset button")].map((b) => b.disabled)`,
  );
  if (!disabled[2] || !disabled[3]) {
    throw new Error(
      `Kanji and Vocab should be disabled with only kana learned: ${disabled.join(",")}`,
    );
  }
  await log(
    "step 5: filters show All/Kana/Kanji/Vocab/Grammar, Kanji and Vocab disabled with only kana learned",
  );
  await shot("04-filters");
}

async function assertNarrowHeaderFits(cdp, log, shot) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 320,
    height: 760,
    deviceScaleFactor: 1,
    mobile: true,
  });
  const href = await cdp.evalExpr("location.href");
  await cdp.navigate(href);
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("in this selection")`), {
    label: "practice page reloaded at 320px",
  });
  const headerOverflow = await cdp.evalExpr(`
    (() => {
      const header = document.querySelector("header nav");
      return header ? header.scrollWidth > header.clientWidth + 1 : null;
    })()
  `);
  if (headerOverflow) throw new Error("header nav overflows at 320px");
  const current = await cdp.evalExpr(
    `document.querySelector('header a[aria-current="page"]')?.textContent.trim()`,
  );
  if (current !== "Practice") throw new Error(`expected Practice marked current, got ${current}`);
  await log(
    "step 6: at 320px the header fits on one line and Practice is marked as the current page",
  );
  await shot("05-320px");
  await cdp.send("Emulation.clearDeviceMetricsOverride", {});
}

export async function run({ cdp, log, shot, baseUrl, dataDir }) {
  await ensurePracticeUser(dataDir);
  await signInAndGoToPractice(cdp, baseUrl, PRACTICE_USER);
  await assertNoPracticeYet(cdp, log, shot);

  const { db, learned } = learnThreeCards(dataDir, PRACTICE_USER.username);
  const before = tableCounts(db);

  await assertFilteredToLearnedCards(cdp, log, shot, learned.length);
  await assertFilters(cdp, log, shot);
  await assertCyclesWithoutRepeat(cdp, log, shot, learned.length);
  await assertAgainSoonReturnsWithinSix(cdp, log);
  await assertNarrowHeaderFits(cdp, log, shot);

  const after = tableCounts(db);
  if (JSON.stringify(after) !== JSON.stringify(before)) {
    throw new Error(
      `user_cards/review_logs changed while practicing: before=${JSON.stringify(before)} after=${JSON.stringify(after)}`,
    );
  }
  await log(
    `step 7: user_cards and review_logs unchanged by practicing (${JSON.stringify(after)})`,
  );
}
