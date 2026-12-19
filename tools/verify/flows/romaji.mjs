import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { connect } from "../../../src/server/db/connect.ts";
import { cards, units, users } from "../../../src/server/db/schema.ts";
import { recordReview } from "../../../src/server/queue.ts";
import { Rating } from "../../../src/server/scheduler.ts";
import { waitFor } from "../lib/cdp.mjs";

function setReactValue(selector, value) {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
  })()`;
}

async function signIn(cdp, baseUrl, user) {
  await cdp.navigate(`${baseUrl}/login`);
  await cdp.evalExpr(setReactValue('input[name="username"]', user.username));
  await cdp.evalExpr(setReactValue('input[name="password"]', user.password));
  await cdp.evalExpr(`document.querySelector("form").requestSubmit()`);
  await waitFor(async () => ((await cdp.evalExpr("location.pathname")) === "/" ? true : null), {
    label: "signed in, landed on /",
  });
}

function findCard(db, kind, frontJson) {
  const [row] = db
    .select({ cardId: cards.id })
    .from(cards)
    .innerJoin(units, eq(units.id, cards.unitId))
    .where(and(eq(units.kind, kind), eq(cards.frontJson, frontJson)))
    .all();
  if (!row) throw new Error(`no ${kind} card with front ${frontJson} in the seed`);
  return row.cardId;
}

function learnKnownCards(dataDir, username) {
  const db = connect(join(dataDir, "app.db"));
  const [dbUser] = db.select().from(users).where(eq(users.username, username)).all();
  if (!dbUser) throw new Error(`verify user ${username} not found`);
  const kanjiCardId = findCard(db, "kanji", '{"char":"日"}');
  const vocabCardId = findCard(db, "vocab", '{"word":"食べる"}');
  recordReview(db, dbUser.id, kanjiCardId, Rating.Good);
  recordReview(db, dbUser.id, vocabCardId, Rating.Good);
}

async function gotoPractice(cdp, baseUrl, kind) {
  await cdp.navigate(`${baseUrl}/practice?kind=${kind}`);
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("in this selection")`), {
    label: `practice loaded for kind=${kind}`,
  });
}

async function revealCard(cdp) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Show answer"))?.click()`,
  );
  await waitFor(
    async () =>
      (await cdp.evalExpr(`document.body.innerText.includes("Again soon")`)) ? true : null,
    { label: "card turned, Next/Again soon shown" },
  );
}

function readRomaji(cdp) {
  return cdp.evalExpr(`
    (() => {
      const el = document.querySelector('[lang="ja-Latn"]');
      if (!el) return null;
      return { text: el.textContent.trim(), lang: el.getAttribute("lang") };
    })()
  `);
}

async function assertTurnedRomaji(cdp, baseUrl, kind, expected) {
  await gotoPractice(cdp, baseUrl, kind);
  await revealCard(cdp);
  const romaji = await readRomaji(cdp);
  if (!romaji) throw new Error(`no [lang="ja-Latn"] element on the turned ${kind} card`);
  if (romaji.lang !== "ja-Latn") {
    throw new Error(`${kind} romaji not marked ja-Latn, got ${romaji.lang}`);
  }
  if (romaji.text !== expected) {
    throw new Error(`${kind} romaji was "${romaji.text}", expected "${expected}"`);
  }
}

export async function run({ cdp, log, shot, baseUrl, user, dataDir }) {
  learnKnownCards(dataDir, user.username);
  await signIn(cdp, baseUrl, user);

  await assertTurnedRomaji(cdp, baseUrl, "kanji", "nichi / hi");
  await log('step 4: turned kanji card (日) shows "nichi / hi" marked lang="ja-Latn"');
  await shot("kanji-romaji");

  await assertTurnedRomaji(cdp, baseUrl, "vocab", "taberu");
  await log('step 5: turned vocab card (食べる) shows "taberu" marked lang="ja-Latn"');
  await shot("vocab-romaji");
}
