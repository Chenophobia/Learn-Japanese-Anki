import { join } from "node:path";
import { asc, eq } from "drizzle-orm";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { connect } from "../../../src/server/db/connect.ts";
import {
  cards,
  chapters,
  reviewLogs,
  units,
  userCards,
  users,
} from "../../../src/server/db/schema.ts";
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

function learnedTopics(dataDir, username) {
  const db = connect(join(dataDir, "app.db"));
  const [dbUser] = db.select().from(users).where(eq(users.username, username)).all();
  const chapterRows = db.select().from(chapters).orderBy(asc(chapters.order)).all();
  if (chapterRows.length < 2) throw new Error("seed has fewer than two chapters");

  const unitsOf = (chapterId) =>
    db.select().from(units).where(eq(units.chapterId, chapterId)).orderBy(asc(units.order)).all();

  const ch1 = chapterRows[0];
  const ch2 = chapterRows[1];
  const ch1Units = unitsOf(ch1.id);
  const ch2Units = unitsOf(ch2.id);
  if (ch1Units.length < 2 || ch2Units.length < 1) {
    throw new Error("seed chapters do not have the units this flow needs");
  }

  const topics = [
    { unit: ch1Units[0], chapterTitle: ch1.title },
    { unit: ch1Units[1], chapterTitle: ch1.title },
    { unit: ch2Units[0], chapterTitle: ch2.title },
  ];

  const now = new Date().toISOString();
  const result = [];
  for (const { unit, chapterTitle } of topics) {
    const topicCards = db
      .select()
      .from(cards)
      .where(eq(cards.unitId, unit.id))
      .orderBy(asc(cards.order))
      .all()
      .slice(0, 2);
    if (topicCards.length < 2) throw new Error(`unit ${unit.title} has fewer than two cards`);
    for (const card of topicCards) {
      db.insert(userCards)
        .values({
          userId: dbUser.id,
          cardId: card.id,
          state: 2,
          stability: 3,
          difficulty: 5,
          due: now,
          scheduledDays: 1,
          learningSteps: 0,
          reps: 1,
          lapses: 0,
          lastReview: now,
        })
        .run();
    }
    result.push({ title: unit.title, chapterTitle, learned: topicCards.length });
  }
  return { db, topics: result };
}

function tableCounts(db) {
  return {
    userCards: db.select().from(userCards).all().length,
    reviewLogs: db.select().from(reviewLogs).all().length,
  };
}

async function reloadPractice(cdp) {
  await cdp.evalExpr(`location.reload()`);
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("chosen")`), {
    label: "practice page reloaded with the topic picker",
  });
}

async function openPicker(cdp) {
  await cdp.evalExpr(`
    (() => {
      const d = document.querySelector("main details");
      if (d && !d.open) d.querySelector("summary").click();
    })()
  `);
  await waitFor(() => cdp.evalExpr(`!!document.querySelector("main details[open]")`), {
    label: "topic picker opened",
  });
}

async function closePicker(cdp) {
  await cdp.evalExpr(`
    (() => {
      const d = document.querySelector("main details");
      if (d && d.open) d.querySelector("summary").click();
    })()
  `);
}

async function setTopicChecked(cdp, title, checked) {
  await cdp.evalExpr(`
    (() => {
      const label = [...document.querySelectorAll("main details label")]
        .find((l) => l.textContent.includes(${JSON.stringify(title)}));
      if (!label) throw new Error("no topic control for " + ${JSON.stringify(title)});
      const input = label.querySelector('input[type=checkbox]');
      if (input.checked !== ${checked}) input.click();
    })()
  `);
}

function readSelectionCount(cdp) {
  return cdp.evalExpr(`
    (() => {
      const m = document.body.innerText.match(/(\\d+) cards? from (\\d+) topics?/);
      return m ? { cards: Number(m[1]), topics: Number(m[2]) } : null;
    })()
  `);
}

async function assertSelectionCount(cdp, expectedCards, expectedTopics, label) {
  const got = await waitFor(() => readSelectionCount(cdp), { label });
  if (got.cards !== expectedCards || got.topics !== expectedTopics) {
    throw new Error(
      `expected "${expectedCards} cards from ${expectedTopics} topics", got ${JSON.stringify(got)}`,
    );
  }
}

async function assertPickerLists(cdp, log, topics) {
  await openPicker(cdp);
  const text = await cdp.evalExpr(`document.querySelector("main details").innerText`);
  for (const topic of topics) {
    if (!text.includes(topic.title)) throw new Error(`picker is missing topic "${topic.title}"`);
    if (!text.includes(topic.chapterTitle)) {
      throw new Error(`picker is missing chapter "${topic.chapterTitle}"`);
    }
  }
  const countMarks = (text.match(/\(2\)/g) ?? []).length;
  if (countMarks !== topics.length) {
    throw new Error(`expected ${topics.length} topics each showing (2), saw ${countMarks}`);
  }
  await log(
    `step 2: the picker lists ${topics.length} learned topics under their chapters, each with 2 cards`,
  );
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

async function assertCyclesWithoutRepeat(cdp, log, cardCount, step) {
  const seenFronts = [];
  for (let i = 0; i < cardCount * 2 + 1; i++) {
    seenFronts.push(await turnAndAdvance(cdp));
  }
  const distinct = new Set(seenFronts);
  if (distinct.size !== cardCount) {
    throw new Error(
      `expected ${cardCount} distinct cards across a full cycle, saw ${JSON.stringify(seenFronts)}`,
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
    `${step}: practice cycled through all ${distinct.size} cards more than once, shuffled, no immediate repeat (${JSON.stringify(seenFronts)})`,
  );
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

async function assertChooseATopic(cdp, log, shot) {
  await openPicker(cdp);
  await cdp.evalExpr(
    `[...document.querySelectorAll("main details button")].find((b) => b.textContent.trim() === "None")?.click()`,
  );
  await waitFor(
    () => cdp.evalExpr(`document.body.innerText.includes("Choose at least one topic")`),
    { label: "choose-a-topic message shown with nothing selected" },
  );
  const hasCardButtons = await cdp.evalExpr(`
    [...document.querySelectorAll("main button")]
      .some((b) => /Show answer|Next/.test(b.textContent))
  `);
  if (hasCardButtons) throw new Error("Next/Show answer offered with no topic chosen");
  await log(
    'step 7: clearing every topic shows the "choose a topic" message with no card controls',
  );
  await shot("09-none-state");
}

async function assertNarrowPickerFits(cdp, log, shot) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 320,
    height: 760,
    deviceScaleFactor: 1,
    mobile: true,
  });
  const href = await cdp.evalExpr("location.href");
  await cdp.navigate(href);
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("chosen")`), {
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

  await closePicker(cdp);
  await shot("07-picker-closed-320");
  await openPicker(cdp);
  const pickerOverflow = await cdp.evalExpr(`
    (() => {
      const el = document.querySelector("main details");
      return el ? el.scrollWidth > el.clientWidth + 1 : null;
    })()
  `);
  if (pickerOverflow) throw new Error("topic picker overflows horizontally at 320px");
  await shot("08-picker-open-320");
  await log(
    "step 6: at 320px the header fits, Practice is current, and the picker opens without sideways scroll",
  );
  await cdp.send("Emulation.clearDeviceMetricsOverride", {});
  await cdp.navigate(href);
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("chosen")`), {
    label: "practice page back at desktop width",
  });
}

export async function run({ cdp, log, shot, baseUrl, dataDir }) {
  await ensurePracticeUser(dataDir);
  await signInAndGoToPractice(cdp, baseUrl, PRACTICE_USER);
  await assertNoPracticeYet(cdp, log, shot);

  const { db, topics } = learnedTopics(dataDir, PRACTICE_USER.username);
  const before = tableCounts(db);

  await reloadPractice(cdp);
  await closePicker(cdp);
  await shot("02-picker-closed");
  await assertPickerLists(cdp, log, topics);
  await shot("03-picker-open");

  await assertSelectionCount(cdp, 6, 3, "initial selection is all learned cards");
  await closePicker(cdp);
  await assertCyclesWithoutRepeat(cdp, log, 6, "step 3");
  await assertAgainSoonReturnsWithinSix(cdp, log);

  await openPicker(cdp);
  await setTopicChecked(cdp, topics[1].title, false);
  await assertSelectionCount(cdp, 4, 2, "selection drops to two topics without reloading");
  await closePicker(cdp);
  await assertCyclesWithoutRepeat(cdp, log, 4, "step 5a");
  await log(
    `step 5: unchecking "${topics[1].title}" immediately left 4 cards from 2 topics, and its cards never appeared`,
  );

  await reloadPractice(cdp);
  await assertSelectionCount(cdp, 4, 2, "the two-topic choice survives a reload");
  await log("step 5b: the two-topic choice is carried in the address and survives a reload");

  await assertNarrowPickerFits(cdp, log, shot);
  await assertChooseATopic(cdp, log, shot);

  const after = tableCounts(db);
  if (JSON.stringify(after) !== JSON.stringify(before)) {
    throw new Error(
      `user_cards/review_logs changed while practicing: before=${JSON.stringify(before)} after=${JSON.stringify(after)}`,
    );
  }
  await log(
    `step 8: user_cards and review_logs unchanged by practicing (${JSON.stringify(after)})`,
  );
}
