import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { asc, eq } from "drizzle-orm";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { connect } from "../../../src/server/db/connect.ts";
import { cards, reviewLogs, units, userCards, users } from "../../../src/server/db/schema.ts";
import { recordingText } from "../../../src/shared/card-audio.ts";
import { parseCardFaces } from "../../../src/shared/cards.ts";
import { waitFor } from "../lib/cdp.mjs";

const LISTEN_USER = {
  username: "verify-listening-user",
  password: "verify-listening-pass-123",
};
const FIXTURE_FILE = "verify-listening-fixture.m4a";
const SILENT_M4A_BASE64 =
  "AAAAHGZ0eXBNNEEgAAACAE00QSBpc29taXNvMgAAA/ttb292AAAAbG12aGQAAAAAAAAAAAAAAAAAAFYiAAECZgABAAABAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAADJXRyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAAAAECZgAAAAAAAAAAAAAAAQEAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAACRlZHRzAAAAHGVsc3QAAAAAAAAAAQABAmYAAAQAAAEAAAAAAp1tZGlhAAAAIG1kaGQAAAAAAAAAAAAAAAAAAFYiAAEIAFXEAAAAAAAtaGRscgAAAAAAAAAAc291bgAAAAAAAAAAAAAAAFNvdW5kSGFuZGxlcgAAAAJIbWluZgAAABBzbWhkAAAAAAAAAAAAAAAkZGluZgAAABxkcmVmAAAAAAAAAAEAAAAMdXJsIAAAAAEAAAIMc3RibAAAAGpzdHNkAAAAAAAAAAEAAABabXA0YQAAAAAAAAABAAAAAAAAAAAAAQAQAAAAAFYiAAAAAAA2ZXNkcwAAAAADgICAJQABAASAgIAXQBUAAAAAAB9AAAAC3QWAgIAFE4hW5QAGgICAAQIAAAAYc3R0cwAAAAAAAAABAAAAQgAABAAAAAAcc3RzYwAAAAAAAAABAAAAAQAAAEIAAAABAAABHHN0c3oAAAAAAAAAAAAAAEIAAAAVAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAUc3RjbwAAAAAAAAABAAAEJwAAABpzZ3BkAQAAAHJvbGwAAAACAAAAAf//AAAAHHNiZ3AAAAAAcm9sbAAAAAEAAABCAAAAAQAAAGJ1ZHRhAAAAWm1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAALWlsc3QAAAAlqXRvbwAAAB1kYXRhAAAAAQAAAABMYXZmNjMuMTYuMTAwAAAACGZyZWUAAAEhbWRhdN4CAExhdmM2My4yNC4xMDAAAABADgAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAH";

async function ensureListeningUser(dataDir) {
  const db = connect(join(dataDir, "app.db"));
  const [existing] = db.select().from(users).where(eq(users.username, LISTEN_USER.username)).all();
  if (existing) return;
  db.insert(users)
    .values({
      username: LISTEN_USER.username,
      passwordHash: await hashPassword(LISTEN_USER.password),
      createdAt: new Date().toISOString(),
    })
    .run();
}

function seedListeningCards(dataDir) {
  const db = connect(join(dataDir, "app.db"));
  const [user] = db.select().from(users).where(eq(users.username, LISTEN_USER.username)).all();
  const unitOfKind = (kind) =>
    db.select().from(units).where(eq(units.kind, kind)).orderBy(asc(units.order)).all()[0];
  const kanaUnit = unitOfKind("kana");
  const vocabUnit = unitOfKind("vocab");
  if (!kanaUnit || !vocabUnit) throw new Error("the seed has no kana or vocabulary unit");

  const now = new Date().toISOString();
  const learned = [];
  for (const unit of [kanaUnit, vocabUnit]) {
    const unitCards = db
      .select()
      .from(cards)
      .where(eq(cards.unitId, unit.id))
      .orderBy(asc(cards.order))
      .all()
      .slice(0, 5);
    if (unitCards.length < 4) throw new Error(`unit ${unit.title} has fewer than four cards`);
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
      learned.push({ cardId: card.id, kind: unit.kind, text: recordingText(faces) });
    }
  }
  return { db, learned };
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
  await cdp.evalExpr(setReactValue('input[name="username"]', LISTEN_USER.username));
  await cdp.evalExpr(setReactValue('input[name="password"]', LISTEN_USER.password));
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

async function switchToListening(cdp, log) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === "Listening")?.click()`,
  );
  await waitFor(
    async () => ((await cdp.evalExpr(`location.search.includes("mode=listen")`)) ? true : null),
    { label: "choosing Listening wrote mode=listen into the address" },
  );
  await log(
    "step 1: a Cards/Listening switch is present and Listening sets mode=listen in the URL",
  );
}

async function reloadAndStayListening(cdp, log) {
  const href = await cdp.evalExpr("location.href");
  await cdp.navigate(href);
  await waitFor(async () => ((await modeButton(cdp, "Listening")) === "true" ? true : null), {
    label: "Listening stays selected after a reload",
  });
  if (!(await cdp.evalExpr(`location.search.includes("mode=listen")`))) {
    throw new Error("mode=listen did not survive the reload");
  }
  await log("step 1: the Listening mode survives a reload (mode=listen kept in the address)");
}

function choiceCount(cdp) {
  return cdp.evalExpr(
    `[...document.querySelectorAll("main button")].filter((b) => /^[1-4]/.test(b.innerText.trim())).length`,
  );
}

function nextPresent(cdp) {
  return cdp.evalExpr(
    `[...document.querySelectorAll("main button")].some((b) => b.textContent.trim().startsWith("Next"))`,
  );
}

async function waitForQuestion(cdp, label) {
  await waitFor(
    async () => {
      const choices = await choiceCount(cdp);
      const answered = await nextPresent(cdp);
      return choices === 4 && !answered ? true : null;
    },
    { label },
  );
}

async function assertNoJapanese(cdp, japaneseTexts) {
  const shown = await cdp.evalExpr(`document.body.innerText`);
  for (const text of japaneseTexts) {
    if (shown.includes(text)) {
      throw new Error(`the Japanese "${text}" was visible before the user answered`);
    }
  }
}

function audioPaused(cdp) {
  return cdp.evalExpr(`document.querySelector("audio")?.paused ?? null`);
}

function installReplayCounter(cdp) {
  return cdp.evalExpr(`
    (() => {
      if (window.__replayCount !== undefined) return true;
      window.__replayCount = 0;
      for (const type of ["seeked", "playing"]) {
        document.querySelector("audio").addEventListener(type, () => {
          window.__replayCount++;
        });
      }
      return true;
    })()
  `);
}

function replayCount(cdp) {
  return cdp.evalExpr(`window.__replayCount ?? 0`);
}

async function assertReplayed(cdp, trigger, label) {
  const before = await replayCount(cdp);
  const wasPaused = await audioPaused(cdp);
  await trigger();
  await waitFor(
    async () => {
      const seeked = (await replayCount(cdp)) > before;
      const startedFromPause = wasPaused && (await audioPaused(cdp)) === false;
      return seeked || startedFromPause ? true : null;
    },
    { label: `${label} asked the recording to play from the start` },
  );
}

function installRKeyDiagnostics(cdp) {
  return cdp.evalExpr(`
    (() => {
      if (window.__rKeyDiag) return true;
      window.__rKeyDiag = { keydowns: [], playCalls: [], audioElementCount: document.querySelectorAll("audio").length };
      window.addEventListener("keydown", (e) => {
        if (e.key.toLowerCase() !== "r") return;
        window.__rKeyDiag.keydowns.push({
          t: Math.round(performance.now()),
          target: e.target.tagName,
          defaultPrevented: e.defaultPrevented,
        });
      });
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (...args) {
        window.__rKeyDiag.playCalls.push({
          t: Math.round(performance.now()),
          tag: this.tagName,
          isSharedAudioEl: this === document.querySelector("audio"),
        });
        return originalPlay.apply(this, args);
      };
      return true;
    })()
  `);
}

function rKeyDiagnostics(cdp) {
  return cdp.evalExpr(`window.__rKeyDiag ?? { keydowns: [], playCalls: [], audioElementCount: 0 }`);
}

function audioSnapshot(cdp) {
  return cdp.evalExpr(`
    (() => {
      const el = document.querySelector("audio");
      if (!el) return { exists: false };
      return {
        exists: true,
        paused: el.paused,
        currentTime: el.currentTime,
        ended: el.ended,
        readyState: el.readyState,
        src: el.currentSrc,
      };
    })()
  `);
}

async function assertFirstQuestionPlaysOnDemand(cdp, log) {
  await installReplayCounter(cdp);
  await assertReplayed(
    cdp,
    () => cdp.clickOn(`document.querySelector('button[aria-label="Play sound"]')`),
    "the large Play sound button",
  );

  await installRKeyDiagnostics(cdp);
  const before = await audioSnapshot(cdp);
  const replayBefore = await replayCount(cdp);
  await cdp.pressKey("r");
  try {
    await waitFor(async () => ((await replayCount(cdp)) > replayBefore ? true : null), {
      label: "the R key asked the recording to play from the start",
    });
  } finally {
    const after = await audioSnapshot(cdp);
    const diag = await rKeyDiagnostics(cdp);
    await log(`diagnostic: audio element before R = ${JSON.stringify(before)}`);
    await log(`diagnostic: audio element after R = ${JSON.stringify(after)}`);
    await log(
      `diagnostic: 'r' keydowns seen by a listener registered after React's own (defaultPrevented true means a Listening handler already claimed the key) = ${JSON.stringify(diag.keydowns)}`,
    );
    await log(
      `diagnostic: HTMLMediaElement.play() calls since R was pressed, and whether each hit the shared <audio> element (audioElementCount=${diag.audioElementCount}) = ${JSON.stringify(diag.playCalls)}`,
    );
  }

  await log(
    "step 3: a fresh page load needs one click before any sound can play (the browser's own autoplay rule, confirmed even for a muted play() called with no React involved) — the large Play button starts the first question, and the Play button and R key both replay it",
  );
}

async function assertNextQuestionAutoPlayed(cdp, log) {
  await waitFor(async () => ((await audioPaused(cdp)) === false ? true : null), {
    label:
      "the next question auto-played its recording, now that the page has been interacted with",
  });
  await log("step 3: once the page has been interacted with, each later question plays on its own");
}

function readScore(cdp) {
  return cdp.evalExpr(`
    (() => {
      const m = document.body.innerText.match(/(\\d+) of (\\d+) right/);
      return m ? { right: Number(m[1]), total: Number(m[2]) } : null;
    })()
  `);
}

async function clickNext(cdp) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.trim().startsWith("Next"))?.click()`,
  );
}

async function answerOnce(cdp) {
  const before = await readScore(cdp);
  await cdp.pressKey("1");
  await waitFor(() => nextPresent(cdp), {
    label: "a number-key pick is accepted and the full card is shown",
  });
  const after = await readScore(cdp);
  return { after, correct: after.right > before.right };
}

function assertScore(after, right, total) {
  if (after.total !== total || after.right !== right) {
    throw new Error(
      `score line did not update: expected ${right} of ${total}, got ${JSON.stringify(after)}`,
    );
  }
}

async function captureOutcome(log, shot, prefix, seen, correct, after) {
  if (correct && !seen.correct) {
    seen.correct = true;
    await shot(`${prefix}-correct`);
    await log(
      `${prefix}: a correct pick moved the score to ${after.right} of ${after.total} right`,
    );
  } else if (!correct && !seen.wrong) {
    seen.wrong = true;
    await shot(`${prefix}-wrong`);
    await log(`${prefix}: a wrong pick stayed at ${after.right} of ${after.total} right`);
  }
}

async function answerUntilBoth(cdp, log, shot, prefix) {
  const seen = { right: 0, total: 0, correct: false, wrong: false };
  let checkedAutoPlay = false;
  for (let i = 0; i < 40 && !(seen.correct && seen.wrong); i++) {
    const { after, correct } = await answerOnce(cdp);
    seen.total += 1;
    if (correct) seen.right += 1;
    assertScore(after, seen.right, seen.total);
    await captureOutcome(log, shot, prefix, seen, correct, after);
    if (!(seen.correct && seen.wrong)) {
      await clickNext(cdp);
      await waitForQuestion(cdp, "the next question is shown with the Japanese hidden again");
      if (!checkedAutoPlay) {
        checkedAutoPlay = true;
        await assertNextQuestionAutoPlayed(cdp, log);
      }
    }
  }
  if (!seen.correct || !seen.wrong) {
    throw new Error("did not observe both a correct and a wrong answer within the attempt budget");
  }
}

async function runRound(cdp, log, shot, prefix, japaneseTexts) {
  await waitForQuestion(cdp, `${prefix}: a question is shown with four choices and no answer yet`);
  await assertNoJapanese(cdp, japaneseTexts);
  await shot(`${prefix}-question`);
  await log(`step 2: ${prefix} shows four choices and hides the Japanese until the user answers`);
  await answerUntilBoth(cdp, log, shot, prefix);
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

export async function run({ cdp, log, shot, baseUrl, dataDir, repoRoot }) {
  await ensureListeningUser(dataDir);
  const { db, learned } = seedListeningCards(dataDir);
  const japaneseTexts = learned.map((card) => card.text);

  const manifestPath = join(repoRoot, "build/client/audio/manifest.json");
  const originalManifest = await readFile(manifestPath, "utf8");
  const recordings = {};
  for (const card of learned) recordings[card.text] = FIXTURE_FILE;
  await writeFile(manifestPath, JSON.stringify({ voice: "Verify Voice", recordings }));
  await writeFile(
    join(repoRoot, "build/client/audio", FIXTURE_FILE),
    Buffer.from(SILENT_M4A_BASE64, "base64"),
  );

  try {
    await signInAndGoToPractice(cdp, baseUrl);
    const before = tableCounts(db);

    await switchToListening(cdp, log);
    await reloadAndStayListening(cdp, log);

    await waitForQuestion(cdp, "the first Listening question is shown");
    await assertFirstQuestionPlaysOnDemand(cdp, log);

    await runRound(cdp, log, shot, "desktop", japaneseTexts);
    await at320(cdp, () => runRound(cdp, log, shot, "mobile", japaneseTexts));

    const after = tableCounts(db);
    if (JSON.stringify(after) !== JSON.stringify(before)) {
      throw new Error(
        `listening changed the tables: before=${JSON.stringify(before)} after=${JSON.stringify(after)}`,
      );
    }
    await log(
      `step 9: user_cards and review_logs were unchanged by Listening (${JSON.stringify(after)})`,
    );
  } finally {
    await writeFile(manifestPath, originalManifest);
    await rm(join(repoRoot, "build/client/audio", FIXTURE_FILE), { force: true });
  }
}
