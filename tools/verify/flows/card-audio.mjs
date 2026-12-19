import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { and, asc, eq, isNull } from "drizzle-orm";
import { connect } from "../../../src/server/db/connect.ts";
import { cards, chapters, units, userCards, users } from "../../../src/server/db/schema.ts";
import { recordingText } from "../../../src/shared/card-audio.ts";
import { parseCardFaces } from "../../../src/shared/cards.ts";
import { waitFor } from "../lib/cdp.mjs";

const FIXTURE_FILE = "verify-fixture.m4a";
const MISSING_FILE = "verify-fixture-missing.m4a";
const FLIP_SETTLE_MS = 400;
const SILENT_M4A_BASE64 =
  "AAAAHGZ0eXBNNEEgAAACAE00QSBpc29taXNvMgAAA/ttb292AAAAbG12aGQAAAAAAAAAAAAAAAAAAFYiAAECZgABAAABAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAADJXRyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAAAAECZgAAAAAAAAAAAAAAAQEAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAACRlZHRzAAAAHGVsc3QAAAAAAAAAAQABAmYAAAQAAAEAAAAAAp1tZGlhAAAAIG1kaGQAAAAAAAAAAAAAAAAAAFYiAAEIAFXEAAAAAAAtaGRscgAAAAAAAAAAc291bgAAAAAAAAAAAAAAAFNvdW5kSGFuZGxlcgAAAAJIbWluZgAAABBzbWhkAAAAAAAAAAAAAAAkZGluZgAAABxkcmVmAAAAAAAAAAEAAAAMdXJsIAAAAAEAAAIMc3RibAAAAGpzdHNkAAAAAAAAAAEAAABabXA0YQAAAAAAAAABAAAAAAAAAAAAAQAQAAAAAFYiAAAAAAA2ZXNkcwAAAAADgICAJQABAASAgIAXQBUAAAAAAB9AAAAC3QWAgIAFE4hW5QAGgICAAQIAAAAYc3R0cwAAAAAAAAABAAAAQgAABAAAAAAcc3RzYwAAAAAAAAABAAAAAQAAAEIAAAABAAABHHN0c3oAAAAAAAAAAAAAAEIAAAAVAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAUc3RjbwAAAAAAAAABAAAEJwAAABpzZ3BkAQAAAHJvbGwAAAACAAAAAf//AAAAHHNiZ3AAAAAAcm9sbAAAAAEAAABCAAAAAQAAAGJ1ZHRhAAAAWm1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAALWlsc3QAAAAlqXRvbwAAAB1kYXRhAAAAAQAAAABMYXZmNjMuMTYuMTAwAAAACGZyZWUAAAEhbWRhdN4CAExhdmM2My4yNC4xMDAAAABADgAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAHAAAgBwAAIAcAACAH";

function userRow(dataDir, username) {
  const db = connect(join(dataDir, "app.db"));
  const [row] = db.select().from(users).where(eq(users.username, username)).all();
  return { db, id: row.id };
}

function previewNewCards(db, userId, limit) {
  const rows = db
    .select({
      cardId: cards.id,
      unitKind: units.kind,
      frontJson: cards.frontJson,
      backJson: cards.backJson,
    })
    .from(cards)
    .innerJoin(units, eq(units.id, cards.unitId))
    .innerJoin(chapters, eq(chapters.id, units.chapterId))
    .leftJoin(userCards, and(eq(userCards.cardId, cards.id), eq(userCards.userId, userId)))
    .where(isNull(userCards.cardId))
    .orderBy(asc(chapters.order), asc(units.order), asc(cards.order))
    .limit(limit)
    .all();
  return rows.map((row) => {
    const faces = parseCardFaces(row.unitKind, row.frontJson, row.backJson);
    return { cardId: row.cardId, kind: row.unitKind, text: recordingText(faces) };
  });
}

function setReactValue(selector, value) {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
  })()`;
}

async function signInAndGoToStudy(cdp, baseUrl, user) {
  await cdp.navigate(`${baseUrl}/login`);
  await cdp.evalExpr(setReactValue('input[name="username"]', user.username));
  await cdp.evalExpr(setReactValue('input[name="password"]', user.password));
  await cdp.evalExpr(`document.querySelector("form").requestSubmit()`);
  await waitFor(async () => ((await cdp.evalExpr("location.pathname")) === "/" ? true : null), {
    label: "signed in, landed on /",
  });
  await cdp.navigate(`${baseUrl}/study`);
  await waitFor(
    async () => ((await cdp.evalExpr("location.pathname")) === "/study" ? true : null),
    {
      label: "navigated to /study",
    },
  );
}

function audioSrc(cdp) {
  return cdp.evalExpr(`document.querySelector("audio")?.currentSrc ?? null`);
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
    { label: `${label} restarted the recording from the start` },
  );
}

function playButtonPresent(cdp) {
  return cdp.evalExpr(`document.querySelector('button[aria-label="Play sound"]') !== null`);
}

function ratingButtonsVisible(cdp) {
  return cdp.evalExpr(`document.querySelectorAll(".grid-cols-4 button").length === 4`);
}

async function revealCurrentCard(cdp) {
  await cdp.clickOn(`[...document.querySelectorAll(".text-8xl")].at(-1)`);
  await waitFor(async () => ((await ratingButtonsVisible(cdp)) ? true : null), {
    label: "tapping the card revealed it",
  });
  await new Promise((resolve) => setTimeout(resolve, FLIP_SETTLE_MS));
}

async function rateGoodAndWait(cdp, log, step) {
  await cdp.evalExpr(`
    (() => {
      const btn = [...document.querySelectorAll(".grid-cols-4 button")].find(
        (b) => b.querySelector("span")?.textContent.trim() === "Good",
      );
      btn.click();
    })()
  `);
  await waitFor(async () => ((await ratingButtonsVisible(cdp)) ? null : true), {
    label: "next card arrives face down",
  });
  if ((await audioPaused(cdp)) !== true)
    throw new Error("moving to the next card did not stop the sound");
  await log(step);
}

async function assertHappyPath(cdp, log, shot, card) {
  await waitFor(async () => ((await audioSrc(cdp))?.includes(FIXTURE_FILE) ? true : null), {
    label: "recording preloaded while the card front is still showing",
  });
  await log(
    `step 7: card ${card.cardId} (${card.kind}, "${card.text}") preloaded before it was turned`,
  );
  await installReplayCounter(cdp);

  await revealCurrentCard(cdp);
  await waitFor(async () => ((await replayCount(cdp)) > 0 ? true : null), {
    label: "turning the card played its recording once",
  });
  await log("step 1/3: tapping the card turned it over and played its recording");
  await shot("01-card-turned-playing");

  const buttonSize = await cdp.evalExpr(`
    (() => {
      const r = document.querySelector('button[aria-label="Play sound"]').getBoundingClientRect();
      return { width: r.width, height: r.height };
    })()
  `);
  if (buttonSize.width < 44 || buttonSize.height < 44) {
    throw new Error(`Play sound button too small: ${JSON.stringify(buttonSize)}`);
  }
  await assertReplayed(
    cdp,
    () => cdp.clickOn(`document.querySelector('button[aria-label="Play sound"]')`),
    "the Play sound button",
  );
  await log(
    'step 4: the "Play sound" button is at least 44px square and restarts the recording from the start',
  );

  await assertReplayed(cdp, () => cdp.pressKey("r"), "the R key");
  await log("step 4: pressing R restarted the recording from the start");

  const audioCount = await cdp.evalExpr(`document.querySelectorAll("audio").length`);
  if (audioCount !== 1)
    throw new Error(`expected exactly one <audio> element, found ${audioCount}`);
  await log("step 6: the whole page shares exactly one <audio> element");
  await shot("02-card-back");
}

async function assertNoRecording(cdp, log, card) {
  await revealCurrentCard(cdp);
  if (await playButtonPresent(cdp))
    throw new Error("Play sound button shown for a card with no recording");
  await cdp.pressKey("r");
  if (!(await ratingButtonsVisible(cdp))) throw new Error("R key broke a card with no recording");
  await log(
    `step 8: card ${card.cardId} (${card.kind}, "${card.text}") has no mapped recording — turns fine, no Play sound button, R does nothing`,
  );
}

async function assertFailedLoad(cdp, log, card) {
  await revealCurrentCard(cdp);
  await waitFor(async () => ((await playButtonPresent(cdp)) ? null : true), {
    label: "Play sound button hides itself once the recording 404s",
  });
  if (!(await ratingButtonsVisible(cdp))) throw new Error("a failed recording load broke the card");
  await log(
    `step 8: card ${card.cardId} (${card.kind}, "${card.text}") maps to a missing file — the 404 hides the Play sound button and nothing breaks`,
  );
}

async function assertAutoPlayToggle(cdp, log, shot, baseUrl) {
  const label = await cdp.evalExpr(
    `document.querySelector('button[aria-label^="Automatic sound"]')?.getAttribute("aria-label")`,
  );
  if (label !== "Automatic sound: on")
    throw new Error(`expected autoplay on by default, got ${label}`);

  await cdp.evalExpr(`document.querySelector('button[aria-label^="Automatic sound"]').click()`);
  const offLabel = await cdp.evalExpr(
    `document.querySelector('button[aria-label^="Automatic sound"]')?.getAttribute("aria-label")`,
  );
  if (offLabel !== "Automatic sound: off")
    throw new Error(`toggle did not switch to off, got ${offLabel}`);
  await log("step 5: the speaker toggle announces its on/off state to screen readers");

  await revealCurrentCard(cdp);
  if ((await audioPaused(cdp)) !== true)
    throw new Error("turning the card auto-played despite autoplay being off");
  await log("step 5: with autoplay off, turning the card does not play the recording");

  await assertReplayed(
    cdp,
    () => cdp.clickOn(`document.querySelector('button[aria-label="Play sound"]')`),
    "Play sound with autoplay off",
  );
  await log('step 5: the "Play sound" button still works with autoplay off');
  await shot("03-autoplay-off");

  await cdp.navigate(`${baseUrl}/study`);
  await waitFor(
    async () => ((await cdp.evalExpr("location.pathname")) === "/study" ? true : null),
    {
      label: "reloaded /study",
    },
  );
  const afterReload = await waitFor(
    () =>
      cdp.evalExpr(
        `document.querySelector('button[aria-label^="Automatic sound"]')?.getAttribute("aria-label") ?? null`,
      ),
    { label: "the speaker toggle rendered after the reload" },
  );
  if (afterReload !== "Automatic sound: off")
    throw new Error("autoplay preference did not survive a reload");
  await log("step 5: the autoplay-off preference survived a reload");
}

export async function run({ cdp, log, shot, baseUrl, user, dataDir, repoRoot }) {
  const { db, id: userId } = userRow(dataDir, user.username);
  const preview = previewNewCards(db, userId, 4);
  if (preview.length < 4) {
    throw new Error(`need at least 4 fresh cards to set up the fixture, found ${preview.length}`);
  }

  const manifestPath = join(repoRoot, "build/client/audio/manifest.json");
  const originalManifest = await readFile(manifestPath, "utf8");
  const fixtureBody = Buffer.from(SILENT_M4A_BASE64, "base64");
  const manifest = {
    voice: "Verify Voice",
    recordings: {
      [preview[0].text]: FIXTURE_FILE,
      [preview[2].text]: MISSING_FILE,
      [preview[3].text]: FIXTURE_FILE,
    },
  };

  await writeFile(manifestPath, JSON.stringify(manifest));
  await writeFile(join(repoRoot, "build/client/audio", FIXTURE_FILE), fixtureBody);

  try {
    await signInAndGoToStudy(cdp, baseUrl, user);
    await assertHappyPath(cdp, log, shot, preview[0]);
    await rateGoodAndWait(cdp, log, "advanced past card 1 (has a recording)");
    await assertNoRecording(cdp, log, preview[1]);
    await rateGoodAndWait(cdp, log, "advanced past card 2 (no recording)");
    await assertFailedLoad(cdp, log, preview[2]);
    await rateGoodAndWait(cdp, log, "advanced past card 3 (recording fails to load)");
    await assertAutoPlayToggle(cdp, log, shot, baseUrl);
  } finally {
    await writeFile(manifestPath, originalManifest);
    await rm(join(repoRoot, "build/client/audio", FIXTURE_FILE), { force: true });
  }
}
