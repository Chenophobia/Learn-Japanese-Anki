import { join } from "node:path";
import { eq } from "drizzle-orm";
import { connect } from "../../../src/server/db/connect.ts";
import { reviewLogs, users } from "../../../src/server/db/schema.ts";
import { nextQueueItem, recordReview } from "../../../src/server/queue.ts";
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

async function fillAndSubmit(cdp, username, password) {
  await cdp.evalExpr(setReactValue('input[name="username"]', username));
  await cdp.evalExpr(setReactValue('input[name="password"]', password));
  await cdp.evalExpr(`document.querySelector("form").requestSubmit()`);
}

function pathOf(cdp) {
  return cdp.evalExpr("location.pathname");
}

async function signInAndGoToStudy(cdp, baseUrl, user) {
  await cdp.navigate(`${baseUrl}/login`);
  await fillAndSubmit(cdp, user.username, user.password);
  await waitFor(async () => ((await pathOf(cdp)) === "/" ? true : null), {
    label: "signed in, landed on /",
  });
  await cdp.navigate(`${baseUrl}/study`);
  await waitFor(async () => ((await pathOf(cdp)) === "/study" ? true : null), {
    label: "navigated to /study",
  });
}

function readCounts(cdp) {
  return cdp.evalExpr(`
    (() => {
      const text = document.querySelector("main p")?.lastElementChild?.textContent ?? "";
      const m = text.match(/(\\d+)\\s*due.*?(\\d+)\\s*new/);
      return m ? { due: Number(m[1]), newAvailable: Number(m[2]) } : null;
    })()
  `);
}

function frontAriaHidden(cdp) {
  return cdp.evalExpr(
    `document.querySelector(".text-8xl")?.closest("[aria-hidden]")?.getAttribute("aria-hidden")`,
  );
}

async function clickRatingButton(cdp, label) {
  await cdp.evalExpr(`
    (() => {
      const btn = [...document.querySelectorAll("main button")].find(
        (b) => b.querySelector("span")?.textContent.trim() === ${JSON.stringify(label)},
      );
      if (!btn) throw new Error("rating button not found: ${label}");
      btn.click();
    })()
  `);
}

function userId(dataDir, username) {
  const db = connect(join(dataDir, "app.db"));
  const [row] = db.select().from(users).where(eq(users.username, username)).all();
  return { db, id: row.id };
}

function reviewLogCount(dataDir, username) {
  const { db, id } = userId(dataDir, username);
  return db.select().from(reviewLogs).where(eq(reviewLogs.userId, id)).all().length;
}

async function assertInitialCard(cdp, log, shot) {
  const front = await waitFor(
    () => cdp.evalExpr(`document.querySelector(".text-8xl")?.textContent.trim() || null`),
    { label: "a hiragana card shown face up" },
  );
  const unitTitle = await cdp.evalExpr(
    `document.querySelector("main p span.truncate")?.textContent.trim()`,
  );
  const newPill = await cdp.evalExpr(
    `document.querySelector("main p span.rounded-full")?.textContent.trim()`,
  );
  if (newPill !== "New") throw new Error(`expected a "New" pill, got ${JSON.stringify(newPill)}`);
  const counts = await readCounts(cdp);
  if (!counts) throw new Error("due/new counts did not render");
  if ((await frontAriaHidden(cdp)) !== "false") {
    throw new Error("front face should not be aria-hidden before reveal");
  }
  await log(
    `step 1: unit "${unitTitle}" shows a New pill and the first card face up (${front}), counts ${JSON.stringify(counts)}`,
  );
  await shot("01-card-front");
  return counts;
}

async function assertRatingKeyBeforeRevealIsIgnored(cdp, log) {
  await cdp.evalExpr(
    `window.dispatchEvent(new KeyboardEvent("keydown", { key: "1", bubbles: true }))`,
  );
  if ((await frontAriaHidden(cdp)) !== "false") {
    throw new Error("rating key before reveal should not flip the card");
  }
  await log('step 3: pressing "1" before the answer is shown does nothing');
}

async function assertRevealsOnClick(cdp, log, shot) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Show answer"))?.click()`,
  );
  await waitFor(async () => ((await frontAriaHidden(cdp)) === "true" ? true : null), {
    label: "front face hidden after reveal",
  });
  const frontInert = await cdp.evalExpr(
    `document.querySelector(".text-8xl")?.closest("[inert]") !== null`,
  );
  if (!frontInert) throw new Error("front face missing inert after reveal");
  const labels = await cdp.evalExpr(
    `[...document.querySelectorAll("main .grid-cols-4 button")].map((b) => b.querySelector("span")?.textContent.trim())`,
  );
  if (JSON.stringify(labels) !== JSON.stringify(["Again", "Hard", "Good", "Easy"])) {
    throw new Error(`rating buttons not Again/Hard/Good/Easy: ${labels.join(",")}`);
  }
  const intervals = await cdp.evalExpr(
    `[...document.querySelectorAll("main .grid-cols-4 button")].map((b) => b.querySelectorAll("span")[1]?.textContent.trim())`,
  );
  if (intervals.some((text) => !text))
    throw new Error(`a rating button is missing its interval: ${intervals}`);
  await log(
    `step 2: clicking "Show answer" flips the card; the front face is inert and aria-hidden; buttons ${labels.join("/")} show intervals ${intervals.join(",")}`,
  );
  await shot("02-card-back");
}

async function assertGuardedKeysDoNothing(cdp, log) {
  await cdp.evalExpr(`
    (() => {
      const input = document.createElement("input");
      document.body.appendChild(input);
      input.focus();
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "3", bubbles: true }));
      input.remove();
    })()
  `);
  await cdp.evalExpr(
    `window.dispatchEvent(new KeyboardEvent("keydown", { key: "3", ctrlKey: true, bubbles: true }))`,
  );
  await cdp.evalExpr(
    `window.dispatchEvent(new KeyboardEvent("keydown", { key: "3", repeat: true, bubbles: true }))`,
  );
  if ((await frontAriaHidden(cdp)) !== "true") {
    throw new Error("guarded key presses should not have changed the revealed state");
  }
  await log(
    "step 3: a rating key inside a text field, with a modifier, or on key repeat does nothing",
  );
}

async function assertKeyboardRatingAdvancesCard(cdp, log, shot, before) {
  await cdp.evalExpr(
    `window.dispatchEvent(new KeyboardEvent("keydown", { key: "3", bubbles: true }))`,
  );
  await waitFor(async () => ((await frontAriaHidden(cdp)) === "false" ? true : null), {
    label: "next card arrives face down after rating with the keyboard",
  });
  const after = await waitFor(
    async () => {
      const counts = await readCounts(cdp);
      return counts && (counts.due !== before.due || counts.newAvailable !== before.newAvailable)
        ? counts
        : null;
    },
    { label: "counts updated after rating" },
  );
  await log(
    `step 3/4: rating "3" (Good) by keyboard advanced to the next card, counts now ${JSON.stringify(after)}`,
  );
  await shot("03-next-card");
  return after;
}

async function assertDoubleClickRatesOnce(cdp, log, shot, dataDir, username) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Show answer"))?.click()`,
  );
  await waitFor(async () => ((await frontAriaHidden(cdp)) === "true" ? true : null), {
    label: "card revealed before the double-click test",
  });
  const before = reviewLogCount(dataDir, username);
  await cdp.evalExpr(`
    (() => {
      const btn = [...document.querySelectorAll("main button")].find(
        (b) => b.querySelector("span")?.textContent.trim() === "Good",
      );
      btn.click();
      btn.click();
    })()
  `);
  await waitFor(async () => ((await frontAriaHidden(cdp)) === "false" ? true : null), {
    label: "next card arrives after the double-clicked rating",
  });
  const after = reviewLogCount(dataDir, username);
  if (after - before !== 1) {
    throw new Error(`a double click recorded ${after - before} reviews, expected exactly 1`);
  }
  await log("step 4: clicking a rating button twice in the same tick records exactly one review");
  await shot("04-double-click-guarded");
}

async function assertStaleRatingReturns409(cdp, log, shot, dataDir, username) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Show answer"))?.click()`,
  );
  await waitFor(async () => ((await frontAriaHidden(cdp)) === "true" ? true : null), {
    label: "card revealed before the stale-rating test",
  });

  const { db, id } = userId(dataDir, username);
  const expected = nextQueueItem(db, id);
  if (!expected) throw new Error("no queue item available to move the queue on");
  recordReview(db, id, expected.cardId, Rating.Good);
  await log(
    `step 5: rated card ${expected.cardId} directly against the db, simulating another tab`,
  );

  await clickRatingButton(cdp, "Good");
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("already moved on")`), {
    label: '409 error banner "That card already moved on" shown',
  });
  await waitFor(async () => ((await frontAriaHidden(cdp)) === "false" ? true : null), {
    label: "page refreshes to show the real current card after the 409",
  });
  await log(
    "step 5: the stale rating came back as a 409 and the page now shows the real current card",
  );
  await shot("05-stale-rating-409");
}

async function assertVisibilityToggleKeepsReveal(cdp, log) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Show answer"))?.click()`,
  );
  await waitFor(async () => ((await frontAriaHidden(cdp)) === "true" ? true : null), {
    label: "card revealed before the visibility test",
  });

  await cdp.evalExpr(
    `Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange"));`,
  );
  await cdp.evalExpr(
    `Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange"));`,
  );

  if ((await frontAriaHidden(cdp)) !== "true") {
    throw new Error("hiding and showing the tab while revealed should keep the card revealed");
  }
  await log(
    "step 8: hiding and showing the tab while the answer is revealed keeps the card revealed",
  );
}

export async function run({ cdp, log, shot, baseUrl, user, dataDir }) {
  await signInAndGoToStudy(cdp, baseUrl, user);

  const initialCounts = await assertInitialCard(cdp, log, shot);
  await assertRatingKeyBeforeRevealIsIgnored(cdp, log);
  await assertRevealsOnClick(cdp, log, shot);
  await assertGuardedKeysDoNothing(cdp, log);
  await assertKeyboardRatingAdvancesCard(cdp, log, shot, initialCounts);
  await assertDoubleClickRatesOnce(cdp, log, shot, dataDir, user.username);
  await assertStaleRatingReturns409(cdp, log, shot, dataDir, user.username);
  await assertVisibilityToggleKeepsReveal(cdp, log);
}
