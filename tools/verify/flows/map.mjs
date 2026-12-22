import { join } from "node:path";
import { eq } from "drizzle-orm";
import { connect } from "../../../src/server/db/connect.ts";
import { users } from "../../../src/server/db/schema.ts";
import { nextQueueItem, recordReview } from "../../../src/server/queue.ts";
import { Rating } from "../../../src/server/scheduler.ts";
import { waitFor } from "../lib/cdp.mjs";

const EXPECTED_TRACKS = ["Alphabet", "Kanji", "Vocabulary", "Grammar"];
const EXPECTED_CHAPTERS = 11;
const EXPECTED_UNITS = 50;

function setReactValue(selector, value) {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
  })()`;
}

async function fillAndSubmit(cdp, username, password) {
  await cdp.evalExpr(setReactValue('input[name="username"]', username));
  await cdp.evalExpr(setReactValue('input[name="password"]', password));
  await cdp.evalExpr(`document.querySelector("form").requestSubmit()`);
}

function pathOf(cdp) {
  return cdp.evalExpr("location.pathname");
}

function readCounts(cdp) {
  return cdp.evalExpr(`
    (() => {
      const text = document.querySelector("h1")?.nextElementSibling?.textContent ?? "";
      const m = text.match(/(\\d+)\\s*due now.*?(\\d+)\\s*new available/);
      return m ? { due: Number(m[1]), newAvailable: Number(m[2]) } : null;
    })()
  `);
}

async function assertHeaderAndCounts(cdp, log, shot) {
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("Course map")`), {
    label: "Course map heading rendered",
  });
  const counts = await waitFor(() => readCounts(cdp), { label: "counts rendered" });
  const studyLink = await cdp.evalExpr(
    `document.querySelector('main a[href="/study"]')?.textContent.trim()`,
  );
  if (studyLink !== "Start studying") throw new Error(`no Start studying link: ${studyLink}`);
  await log(
    `step 1: Course map heading and "Start studying" link rendered, counts ${JSON.stringify(counts)}`,
  );
  await shot("01-map");
  return counts;
}

async function assertTrackHeadings(cdp, log) {
  const headings = await cdp.evalExpr(
    `[...document.querySelectorAll("h2")].map((h) => h.textContent.trim())`,
  );
  if (JSON.stringify(headings) !== JSON.stringify(EXPECTED_TRACKS)) {
    throw new Error(`track headings not exactly one each in curriculum order: ${headings}`);
  }
  await log(`step 2: track headings appear once each, in order: ${headings.join(", ")}`);
}

async function assertChapterStructure(cdp, log, shot) {
  const chapterCount = await cdp.evalExpr(`document.querySelectorAll("main details").length`);
  if (chapterCount !== EXPECTED_CHAPTERS) {
    throw new Error(`expected ${EXPECTED_CHAPTERS} chapters, found ${chapterCount}`);
  }
  const unitCount = await cdp.evalExpr(`document.querySelectorAll("main details li").length`);
  if (unitCount !== EXPECTED_UNITS) {
    throw new Error(`expected ${EXPECTED_UNITS} units, found ${unitCount}`);
  }
  const numbers = await cdp.evalExpr(
    `[...document.querySelectorAll('main details > summary span.tabular-nums[aria-hidden="true"]')].map((s) => s.textContent.trim())`,
  );
  const first = numbers.at(0);
  const last = numbers.at(-1);
  if (first !== "01" || last !== String(EXPECTED_CHAPTERS).padStart(2, "0")) {
    throw new Error(`chapter numbers not 01..${EXPECTED_CHAPTERS}: ${numbers.join(",")}`);
  }
  await log(`step 2: ${chapterCount} chapters numbered ${first}..${last}, ${unitCount} units`);

  const openCount = await cdp.evalExpr(
    `[...document.querySelectorAll("main details")].filter((d) => d.open).length`,
  );
  if (openCount !== 1) throw new Error(`expected exactly 1 open chapter, found ${openCount}`);
  const outlinedCount = await cdp.evalExpr(
    `[...document.querySelectorAll("main details")].filter((d) => d.className.includes("border-accent")).length`,
  );
  if (outlinedCount !== 1)
    throw new Error(`expected exactly 1 outlined chapter, found ${outlinedCount}`);
  await log("step 3: exactly one chapter is open and outlined, the rest closed");
  await shot("02-chapter-open");
}

async function assertUnitStates(cdp, log) {
  const currentCount = await cdp.evalExpr(
    `document.querySelectorAll('li[aria-current="step"]').length`,
  );
  if (currentCount !== 1) throw new Error(`expected exactly 1 current unit, found ${currentCount}`);

  const currentHasPill = await cdp.evalExpr(
    `document.querySelector('li[aria-current="step"]')?.textContent.includes("Current")`,
  );
  const currentHasBreathingDot = await cdp.evalExpr(
    `!!document.querySelector('li[aria-current="step"] .path-dot-current')`,
  );
  if (!currentHasPill || !currentHasBreathingDot) {
    throw new Error("current unit is missing its Current pill or breathing dot");
  }

  const lockedTexts = await cdp.evalExpr(
    `[...document.querySelectorAll('li .sr-only')].map((s) => s.textContent)`,
  );
  if (lockedTexts.length === 0) throw new Error("no locked units found on a fresh user");
  if (!lockedTexts.every((text) => text === "Locked")) {
    throw new Error(`non-current units did not all read "Locked": ${lockedTexts.join(",")}`);
  }
  await log(
    `step 4: exactly one current unit with a Current pill and breathing dot; ${lockedTexts.length} locked units read "Locked"`,
  );
}

function rateAnotherCard(dataDir, username) {
  const db = connect(join(dataDir, "app.db"));
  const [dbUser] = db.select().from(users).where(eq(users.username, username)).all();
  const item = nextQueueItem(db, dbUser.id);
  if (!item) throw new Error("no queue item available to rate for the verify user");
  recordReview(db, dbUser.id, item.cardId, Rating.Good);
  return item.cardId;
}

async function assertCountsChangeAfterExternalRating(cdp, log, shot, before, dataDir, username) {
  const cardId = rateAnotherCard(dataDir, username);
  await log(
    `step 5: rated card ${cardId} directly against the db file, simulating a rating on another tab`,
  );

  await cdp.evalExpr(
    `Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange"));`,
  );
  await cdp.evalExpr(
    `Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange"));`,
  );

  const after = await waitFor(
    async () => {
      const counts = await readCounts(cdp);
      return counts && (counts.due !== before.due || counts.newAvailable !== before.newAvailable)
        ? counts
        : null;
    },
    { label: "counts rolled to a new value after the external rating" },
  );
  await log(`step 5: counts rolled from ${JSON.stringify(before)} to ${JSON.stringify(after)}`);
  await shot("03-after-rating");
}

export async function run({ cdp, log, shot, baseUrl, user, dataDir }) {
  await cdp.navigate(`${baseUrl}/login`);
  await fillAndSubmit(cdp, user.username, user.password);
  await waitFor(async () => ((await pathOf(cdp)) === "/" ? true : null), {
    label: "signed in, landed on /",
  });

  const before = await assertHeaderAndCounts(cdp, log, shot);
  await assertTrackHeadings(cdp, log);
  await assertChapterStructure(cdp, log, shot);
  await assertUnitStates(cdp, log);
  await assertCountsChangeAfterExternalRating(cdp, log, shot, before, dataDir, user.username);
}
