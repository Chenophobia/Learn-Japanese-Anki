import { join } from "node:path";
import { asc, eq } from "drizzle-orm";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { connect } from "../../../src/server/db/connect.ts";
import { cards, reviewLogs, units, userCards, users } from "../../../src/server/db/schema.ts";
import { parseCardFaces } from "../../../src/shared/cards.ts";
import { sentencePool } from "../../../src/shared/sentences.ts";
import { waitFor } from "../lib/cdp.mjs";

const SENTENCE_USER = {
  username: "verify-sentences-user",
  password: "verify-sentences-pass-123",
};

async function ensureSentencesUser(dataDir) {
  const db = connect(join(dataDir, "app.db"));
  const [existing] = db
    .select()
    .from(users)
    .where(eq(users.username, SENTENCE_USER.username))
    .all();
  if (existing) return;
  db.insert(users)
    .values({
      username: SENTENCE_USER.username,
      passwordHash: await hashPassword(SENTENCE_USER.password),
      createdAt: new Date().toISOString(),
    })
    .run();
}

function seedSentenceCards(dataDir) {
  const db = connect(join(dataDir, "app.db"));
  const [user] = db.select().from(users).where(eq(users.username, SENTENCE_USER.username)).all();
  const vocabUnit = db
    .select()
    .from(units)
    .where(eq(units.kind, "vocab"))
    .orderBy(asc(units.order))
    .all()[0];
  const grammarUnit = db
    .select()
    .from(units)
    .where(eq(units.kind, "grammar"))
    .orderBy(asc(units.order))
    .all()[0];
  if (!vocabUnit || !grammarUnit) throw new Error("the seed has no vocab or grammar unit");

  const now = new Date().toISOString();
  const allCards = [];
  for (const unit of [vocabUnit, grammarUnit]) {
    const unitCards = db
      .select()
      .from(cards)
      .where(eq(cards.unitId, unit.id))
      .orderBy(asc(cards.order))
      .all()
      .slice(0, 8);
    for (const card of unitCards) {
      db.insert(userCards)
        .values({
          userId: user.id,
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
      const faces = parseCardFaces(unit.kind, card.frontJson, card.backJson);
      allCards.push({ ...faces, cardId: card.id });
    }
  }
  const candidateIds = allCards.map((card) => card.cardId);
  const sentences = sentencePool(allCards, candidateIds);
  if (sentences.length < 3) {
    throw new Error(`expected at least 3 sentences in play, seeded ${sentences.length}`);
  }
  return { db, sentences };
}

function tableCounts(db) {
  return {
    userCards: db.select().from(userCards).all().length,
    reviewLogs: db.select().from(reviewLogs).all().length,
  };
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

async function signInAndGoToPractice(cdp, baseUrl) {
  await cdp.navigate(`${baseUrl}/login`);
  await cdp.evalExpr(setReactValue('input[name="username"]', SENTENCE_USER.username));
  await cdp.evalExpr(setReactValue('input[name="password"]', SENTENCE_USER.password));
  await cdp.evalExpr(`document.querySelector("form").requestSubmit()`);
  await waitFor(async () => ((await pathOf(cdp)) === "/" ? true : null), {
    label: "signed in, landed on /",
  });
  await cdp.navigate(`${baseUrl}/practice`);
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("chosen")`), {
    label: "practice page loaded with the topic picker",
  });
}

function modeButton(cdp, label) {
  return cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === ${JSON.stringify(label)})?.getAttribute("aria-pressed") ?? null`,
  );
}

async function switchToSentences(cdp, log) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === "Sentences")?.click()`,
  );
  await waitFor(
    async () => ((await cdp.evalExpr(`location.search.includes("mode=sentences")`)) ? true : null),
    { label: "choosing Sentences wrote mode=sentences into the address" },
  );
  await log(
    "step 1: a Cards/Listening/Sentences switch is present and Sentences sets mode=sentences in the URL",
  );
}

async function reloadAndStaySentences(cdp, log) {
  const href = await cdp.evalExpr("location.href");
  await cdp.navigate(href);
  await waitFor(async () => ((await modeButton(cdp, "Sentences")) === "true" ? true : null), {
    label: "Sentences stays selected after a reload",
  });
  if (!(await cdp.evalExpr(`location.search.includes("mode=sentences")`))) {
    throw new Error("mode=sentences did not survive the reload");
  }
  await log("step 1: the Sentences mode survives a reload (mode=sentences kept in the address)");
}

async function assertCountLine(cdp, expectedCount) {
  const expectedText = `${expectedCount} sentence${expectedCount === 1 ? "" : "s"} in play`;
  await waitFor(
    async () =>
      (await cdp.evalExpr(`document.body.innerText`)).includes(expectedText) ? true : null,
    { label: `the count line "${expectedText}"` },
  );
}

function englishPrompt(cdp) {
  return cdp.evalExpr(`document.querySelector(".text-ink.mb-4.text-lg")?.textContent.trim()`);
}

async function poolTileTexts(cdp) {
  return cdp.evalExpr(`
    [...document.querySelectorAll('[aria-label="Available tiles"] button')]
      .map((b) => b.textContent.trim())
  `);
}

async function clickPoolTileWithText(cdp, text) {
  const clicked = await cdp.evalExpr(`
    (() => {
      const btn = [...document.querySelectorAll('[aria-label="Available tiles"] button')]
        .find((b) => b.textContent.trim() === ${JSON.stringify(text)});
      if (!btn) return false;
      btn.click();
      return true;
    })()
  `);
  if (!clicked) throw new Error(`no pool tile with text "${text}" to click`);
}

async function placeTiles(cdp, tileTexts) {
  for (const text of tileTexts) await clickPoolTileWithText(cdp, text);
}

function checkPresent(cdp) {
  return cdp.evalExpr(
    `[...document.querySelectorAll("main button")].some((b) => b.textContent.trim() === "Check")`,
  );
}

async function clickCheck(cdp) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === "Check")?.click()`,
  );
}

async function clickNext(cdp) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.trim().startsWith("Next"))?.click()`,
  );
}

function nextPresent(cdp) {
  return cdp.evalExpr(
    `[...document.querySelectorAll("main button")].some((b) => b.textContent.trim().startsWith("Next"))`,
  );
}

function readScore(cdp) {
  return cdp.evalExpr(`
    (() => {
      const m = document.body.innerText.match(/(\\d+) of (\\d+) right/);
      return m ? { right: Number(m[1]), total: Number(m[2]) } : null;
    })()
  `);
}

async function waitForBuildable(cdp, label) {
  await waitFor(
    async () => {
      const prompt = await englishPrompt(cdp);
      const answered = await nextPresent(cdp);
      return prompt && !answered ? true : null;
    },
    { label },
  );
}

function findCurrentSentence(sentences, prompt) {
  const found = sentences.find((s) => s.english === prompt);
  if (!found) throw new Error(`no seeded sentence matches the shown prompt "${prompt}"`);
  return found;
}

async function attemptTurn(cdp, log, shot, sentences, prefix, wantCorrect) {
  await waitForBuildable(cdp, `${prefix}: a sentence prompt is shown with tiles to place`);
  const prompt = await englishPrompt(cdp);
  const sentence = findCurrentSentence(sentences, prompt);
  const pool = await poolTileTexts(cdp);
  if (pool.length < sentence.tiles.length) {
    throw new Error(`fewer pool tiles than answer tiles for "${prompt}"`);
  }

  const order = wantCorrect ? sentence.tiles : [...sentence.tiles].reverse();
  await placeTiles(cdp, order);
  await shot(`${prefix}-building`);
  await log(`${prefix}: placed ${order.length} tile(s) to build an answer`);

  if (!(await checkPresent(cdp))) throw new Error('"Check" did not appear once a tile was placed');
  const before = await readScore(cdp);
  await clickCheck(cdp);
  await waitFor(() => nextPresent(cdp), { label: `${prefix}: Check revealed the full sentence` });
  const after = await readScore(cdp);
  const gotRight = after.right > before.right;
  if (after.total !== before.total + 1) {
    throw new Error(`score total did not advance: before=${before.total} after=${after.total}`);
  }

  const body = await cdp.evalExpr("document.body.innerText");
  if (!body.includes(sentence.english)) throw new Error("the English prompt is gone after Check");
  if (!gotRight) {
    const joined = sentence.tiles.join(" / ");
    if (!body.includes(joined)) {
      throw new Error(`expected the right order "${joined}" to be shown after a wrong answer`);
    }
  }
  await shot(`${prefix}-${gotRight ? "correct" : "wrong"}`);
  await log(
    `${prefix}: a ${gotRight ? "correct" : "wrong"} build moved the score to ${after.right} of ${after.total} right, showing the full sentence${gotRight ? "" : " and the right order"}`,
  );
  await clickNext(cdp);
  return gotRight;
}

async function runRound(cdp, log, shot, prefix, sentences) {
  await assertCountLine(cdp, sentences.length);
  const seen = { correct: false, wrong: false };
  for (let i = 0; i < 20 && !(seen.correct && seen.wrong); i++) {
    const wantCorrect = !seen.correct;
    const gotRight = await attemptTurn(cdp, log, shot, sentences, prefix, wantCorrect);
    if (gotRight) seen.correct = true;
    else seen.wrong = true;
  }
  if (!seen.correct || !seen.wrong) {
    throw new Error("did not observe both a correct and a wrong build within the attempt budget");
  }
}

async function at320(cdp, action) {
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
  await action();
  await cdp.send("Emulation.clearDeviceMetricsOverride", {});
}

export async function run({ cdp, log, shot, baseUrl, dataDir }) {
  await ensureSentencesUser(dataDir);
  const { db, sentences } = seedSentenceCards(dataDir);

  await signInAndGoToPractice(cdp, baseUrl);
  const before = tableCounts(db);

  await switchToSentences(cdp, log);
  await reloadAndStaySentences(cdp, log);

  await runRound(cdp, log, shot, "desktop", sentences);
  await at320(cdp, () => runRound(cdp, log, shot, "mobile", sentences));

  const after = tableCounts(db);
  if (JSON.stringify(after) !== JSON.stringify(before)) {
    throw new Error(
      `sentences changed the tables: before=${JSON.stringify(before)} after=${JSON.stringify(after)}`,
    );
  }
  await log(
    `step 10: user_cards and review_logs were unchanged by Sentences (${JSON.stringify(after)})`,
  );
}
