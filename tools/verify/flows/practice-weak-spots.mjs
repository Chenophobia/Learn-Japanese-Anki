import { join } from "node:path";
import { asc, eq } from "drizzle-orm";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { connect } from "../../../src/server/db/connect.ts";
import { cards, units, userCards, users } from "../../../src/server/db/schema.ts";
import { waitFor } from "../lib/cdp.mjs";

const WEAK_USER = { username: "verify-weak-spots-user", password: "verify-weak-spots-pass-123" };

async function ensureWeakSpotsUser(dataDir) {
  const db = connect(join(dataDir, "app.db"));
  const [existing] = db.select().from(users).where(eq(users.username, WEAK_USER.username)).all();
  if (existing) return;
  db.insert(users)
    .values({
      username: WEAK_USER.username,
      passwordHash: await hashPassword(WEAK_USER.password),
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

async function signInAndGoToStudy(cdp, baseUrl) {
  await cdp.navigate(`${baseUrl}/login`);
  await cdp.evalExpr(setReactValue('input[name="username"]', WEAK_USER.username));
  await cdp.evalExpr(setReactValue('input[name="password"]', WEAK_USER.password));
  await cdp.evalExpr(`document.querySelector("form").requestSubmit()`);
  await waitFor(async () => ((await pathOf(cdp)) === "/" ? true : null), {
    label: "signed in, landed on /",
  });
  await cdp.navigate(`${baseUrl}/study`);
  await waitFor(async () => ((await pathOf(cdp)) === "/study" ? true : null), {
    label: "navigated to /study",
  });
}

function frontAriaHidden(cdp) {
  return cdp.evalExpr(
    `document.querySelector(".text-8xl, .text-5xl, .text-3xl")?.closest("[aria-hidden]")?.getAttribute("aria-hidden")`,
  );
}

async function rateFirstCardAgain(cdp, log, shot) {
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("Show answer")`), {
    label: "a new card is shown face down",
  });
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Show answer"))?.click()`,
  );
  await waitFor(async () => ((await frontAriaHidden(cdp)) === "true" ? true : null), {
    label: "card revealed",
  });
  await cdp.evalExpr(`
    (() => {
      const btn = [...document.querySelectorAll("main button")].find(
        (b) => b.querySelector("span")?.textContent.trim() === "Again",
      );
      if (!btn) throw new Error("Again rating button not found");
      btn.click();
    })()
  `);
  await waitFor(async () => ((await frontAriaHidden(cdp)) === "false" ? true : null), {
    label: "a next card arrives after rating Again",
  });
  await log('step 1: rated the first card "Again" in Study');
  await shot("01-rated-again-in-study");
}

function missedTopic(dataDir, username) {
  const db = connect(join(dataDir, "app.db"));
  const [user] = db.select().from(users).where(eq(users.username, username)).all();
  const row = db
    .select({ cardId: userCards.cardId, unitId: cards.unitId, unitTitle: units.title })
    .from(userCards)
    .innerJoin(cards, eq(cards.id, userCards.cardId))
    .innerJoin(units, eq(units.id, cards.unitId))
    .where(eq(userCards.userId, user.id))
    .all()[0];
  if (!row) throw new Error("expected exactly one learned card after rating Again in Study");
  return { db, user, ...row };
}

function seedCleanTopic(db, user, missedUnitId) {
  const unitRows = db.select().from(units).orderBy(asc(units.order)).all();
  const titleCounts = new Map();
  for (const unit of unitRows) titleCounts.set(unit.title, (titleCounts.get(unit.title) ?? 0) + 1);
  const cleanUnit = unitRows.find((u) => u.id !== missedUnitId && titleCounts.get(u.title) === 1);
  if (!cleanUnit) {
    throw new Error("no unit with a title unique enough in the DOM to pick as the clean topic");
  }
  const [cleanCard] = db
    .select()
    .from(cards)
    .where(eq(cards.unitId, cleanUnit.id))
    .orderBy(asc(cards.order))
    .all();
  if (!cleanCard) throw new Error(`unit ${cleanUnit.title} has no cards`);

  const now = new Date().toISOString();
  db.insert(userCards)
    .values({
      userId: user.id,
      cardId: cleanCard.id,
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
  return cleanUnit.title;
}

async function goToPractice(cdp, baseUrl) {
  await cdp.navigate(`${baseUrl}/practice`);
  await waitFor(async () => ((await pathOf(cdp)) === "/practice" ? true : null), {
    label: "navigated to /practice",
  });
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("chosen")`), {
    label: "practice page loaded with the topic picker",
  });
}

function readWeakCount(cdp) {
  return cdp.evalExpr(`
    (() => {
      const m = document.body.innerText.match(/(\\d+) weak spots? from (\\d+) topics?/);
      return m ? { cards: Number(m[1]), topics: Number(m[2]) } : null;
    })()
  `);
}

async function setWeakSpotsChecked(cdp, checked) {
  await cdp.evalExpr(`
    (() => {
      const label = [...document.querySelectorAll("label")].find(
        (l) => l.textContent.trim() === "Weak spots",
      );
      if (!label) throw new Error("no Weak spots toggle on the page");
      const input = label.querySelector('input[type=checkbox]');
      if (input.checked !== ${checked}) input.click();
    })()
  `);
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

async function assertExactlyTheMissedCard(cdp, log, shot) {
  const got = await waitFor(() => readWeakCount(cdp), {
    label: "weak-spots count line shown",
  });
  if (got.cards !== 1 || got.topics !== 1) {
    throw new Error(`expected "1 weak spot from 1 topic", got ${JSON.stringify(got)}`);
  }
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Show answer"))?.click()`,
  );
  const missedLine = await waitFor(
    () =>
      cdp.evalExpr(
        `document.body.innerText.match(/Missed \\d+ times?(, last on \\d{4}-\\d{2}-\\d{2})?/)?.[0] ?? null`,
      ),
    { label: "the turned card shows its miss line" },
  );
  if (!missedLine.startsWith("Missed 1 time")) {
    throw new Error(`expected "Missed 1 time...", got ${JSON.stringify(missedLine)}`);
  }
  await log(
    `step 2: with Weak spots on, the round holds exactly the one card rated "Again" in Study, showing "${missedLine}"`,
  );
  await shot("02-weak-spot-turned");
}

async function assertNoWeakSpotsInCleanTopic(cdp, log, shot, cleanTopicTitle) {
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("No weak spots here")`), {
    label: 'the "No weak spots here" message is shown for a topic with no misses',
  });
  const hasCardButtons = await cdp.evalExpr(`
    [...document.querySelectorAll("main button")]
      .some((b) => /Show answer|Next/.test(b.textContent))
  `);
  if (hasCardButtons) throw new Error("a card was shown despite there being no weak spots");
  const hasTurnOff = await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].some((b) => b.textContent.includes("Turn off Weak spots"))`,
  );
  if (!hasTurnOff) throw new Error('missing the "Turn off Weak spots" offer in the empty state');
  await log(
    `step 3: choosing only "${cleanTopicTitle}", which has no misses, shows the friendly empty state with no card and an offer to turn Weak spots off`,
  );
  await shot("03-weak-spots-empty");
}

export async function run({ cdp, log, shot, baseUrl, dataDir }) {
  await ensureWeakSpotsUser(dataDir);
  await signInAndGoToStudy(cdp, baseUrl);
  await rateFirstCardAgain(cdp, log, shot);

  const { db, user, unitId, unitTitle } = missedTopic(dataDir, WEAK_USER.username);
  const cleanTopicTitle = seedCleanTopic(db, user, unitId);

  await goToPractice(cdp, baseUrl);
  await setWeakSpotsChecked(cdp, true);
  await openPicker(cdp);
  await setTopicChecked(cdp, cleanTopicTitle, false);
  await assertExactlyTheMissedCard(cdp, log, shot);

  await setTopicChecked(cdp, unitTitle, false);
  await setTopicChecked(cdp, cleanTopicTitle, true);
  await assertNoWeakSpotsInCleanTopic(cdp, log, shot, cleanTopicTitle);

  await log(
    `done: weak spots held exactly the card missed in "${unitTitle}" and emptied out for "${cleanTopicTitle}"`,
  );
}
