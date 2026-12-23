import { join } from "node:path";
import { asc, eq } from "drizzle-orm";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { connect } from "../../../src/server/db/connect.ts";
import { cards, units, userCards, users } from "../../../src/server/db/schema.ts";
import { parseCardFaces } from "../../../src/shared/cards.ts";
import { sentencePool } from "../../../src/shared/sentences.ts";
import { waitFor } from "../lib/cdp.mjs";
import {
  clearDevice,
  DEVICES,
  insetsFor,
  notCovered,
  onScreen,
  setDevice,
} from "../lib/devices.mjs";

const USER = {
  username: "verify-responsive-cards-user",
  password: "verify-responsive-cards-pass-123",
};

const REQUIRED_SIZES = new Set([
  "390x844",
  "375x667",
  "844x390",
  "667x375",
  "820x1180",
  "1180x820",
  "320x568",
]);
const SIZES = DEVICES.filter((device) => REQUIRED_SIZES.has(`${device.width}x${device.height}`));
const TALL_HEIGHT = 700;
const BAR_SEL = '[data-testid="action-bar"]';
const CARD_SEL = '[data-testid="card-area"] .rounded-2xl';
const VISIBLE_CARD_SEL = '[data-testid="card-area"] .rounded-2xl:not([aria-hidden="true"])';
const MIN_CARD_HEIGHT = 120;
const THEMES = ["light", "dark"];
const TWO_LINE_MEANING = "to wear (on the upper body of a person)";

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

function must(result, label) {
  if (!result.ok) throw new Error(`${label}: ${JSON.stringify(result.detail)}`);
}

async function ensureUser(dataDir) {
  const db = connect(join(dataDir, "app.db"));
  const [existing] = db.select().from(users).where(eq(users.username, USER.username)).all();
  if (existing) return;
  db.insert(users)
    .values({
      username: USER.username,
      passwordHash: await hashPassword(USER.password),
      createdAt: new Date().toISOString(),
    })
    .run();
}

function learnCards(db, userId, unitId, limit) {
  const rows = db
    .select()
    .from(cards)
    .where(eq(cards.unitId, unitId))
    .orderBy(asc(cards.order))
    .all()
    .slice(0, limit);
  const now = new Date().toISOString();
  for (const card of rows) {
    db.insert(userCards)
      .values({
        userId,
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
  return rows;
}

function seed(dataDir) {
  const db = connect(join(dataDir, "app.db"));
  const [user] = db.select().from(users).where(eq(users.username, USER.username)).all();
  const unitOfKind = (kind) =>
    db.select().from(units).where(eq(units.kind, kind)).orderBy(asc(units.order)).all()[0];
  const kanaUnit = unitOfKind("kana");
  const vocabUnit = unitOfKind("vocab");
  const grammarUnit = unitOfKind("grammar");
  if (!kanaUnit || !vocabUnit || !grammarUnit) {
    throw new Error("the seed has no kana, vocab or grammar unit");
  }

  learnCards(db, user.id, kanaUnit.id, 10);
  const vocabRows = learnCards(db, user.id, vocabUnit.id, 8);
  const grammarRows = learnCards(db, user.id, grammarUnit.id, 8);

  const faces = [
    ...vocabRows.map((card) => ({
      ...parseCardFaces(vocabUnit.kind, card.frontJson, card.backJson),
      cardId: card.id,
    })),
    ...grammarRows.map((card) => ({
      ...parseCardFaces(grammarUnit.kind, card.frontJson, card.backJson),
      cardId: card.id,
    })),
  ];
  const sentences = sentencePool(
    faces,
    faces.map((face) => face.cardId),
  );
  if (sentences.length === 0) throw new Error("expected at least one sentence in play");
}

async function signIn(cdp, baseUrl) {
  await cdp.navigate(`${baseUrl}/login`);
  await waitFor(() => cdp.evalExpr(`!!document.querySelector('input[name="username"]')`), {
    label: "login form rendered",
  });
  await cdp.evalExpr(setReactValue('input[name="username"]', USER.username));
  await cdp.evalExpr(setReactValue('input[name="password"]', USER.password));
  await cdp.evalExpr(`document.querySelector("form").requestSubmit()`);
  await waitFor(async () => ((await pathOf(cdp)) === "/" ? true : null), {
    label: "signed in, landed on /",
  });
}

function isDark(cdp) {
  return cdp.evalExpr(`document.documentElement.classList.contains("dark")`);
}

async function ensureTheme(cdp, want) {
  if ((await isDark(cdp)) === (want === "dark")) return;
  await cdp.evalExpr(`document.querySelector('header button[aria-label*="theme"]').click()`);
  await waitFor(async () => ((await isDark(cdp)) === (want === "dark") ? true : null), {
    label: `theme switched to ${want}`,
  });
}

async function rectOf(cdp, selector) {
  return cdp.evalExpr(`
    (() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
    })()
  `);
}

async function assertCardContent(cdp, device) {
  const card = await rectOf(cdp, VISIBLE_CARD_SEL);
  if (!card) throw new Error("no visible card face found");
  if (card.height < MIN_CARD_HEIGHT - 0.5) {
    throw new Error(
      `card is only ${card.height}px tall at ${device.width}x${device.height}, need at least ${MIN_CARD_HEIGHT}: ${JSON.stringify(card)}`,
    );
  }
  const violations = await cdp.evalExpr(`
    (() => {
      const face = document.querySelector(${JSON.stringify(VISIBLE_CARD_SEL)});
      face.scrollTop = 0;
      const faceRect = face.getBoundingClientRect();
      const wrapper = face.querySelector(":scope > .max-w-md");
      const coreEls = wrapper
        ? [...wrapper.children].filter((el) => !el.hasAttribute("data-card-overflow"))
        : [...face.children];
      const violations = [];
      for (const el of coreEls) {
        const r = el.getBoundingClientRect();
        const within =
          r.top >= faceRect.top - 0.5 &&
          r.bottom <= faceRect.bottom + 0.5 &&
          r.left >= faceRect.left - 0.5 &&
          r.right <= faceRect.right + 0.5;
        if (!within) {
          violations.push({
            tag: el.tagName,
            text: el.textContent?.trim().slice(0, 40),
            box: { top: r.top, bottom: r.bottom, left: r.left, right: r.right },
          });
        }
      }
      return violations;
    })()
  `);
  if (violations.length > 0) {
    throw new Error(
      `card content spills past its border at ${device.width}x${device.height}: ${JSON.stringify(violations)}, card box ${JSON.stringify(card)}`,
    );
  }
}

async function assertBarAnchored(cdp, device) {
  const insets = insetsFor(device);
  must(await onScreen(cdp, BAR_SEL, device.width, device.height), "action bar off screen");
  const bar = await rectOf(cdp, BAR_SEL);
  if (!bar) throw new Error("action bar not found");
  const distanceFromBottom = device.height - insets.bottom - bar.bottom;
  if (distanceFromBottom < -1 || distanceFromBottom > 16) {
    throw new Error(
      `action bar bottom edge ${bar.bottom} is more than 16px from the screen bottom ${device.height} (inset ${insets.bottom})`,
    );
  }
  if (Math.abs(bar.left) > 0.5 || Math.abs(bar.right - device.width) > 0.5) {
    throw new Error(
      `action bar background does not reach the screen edges: ${JSON.stringify(bar)}`,
    );
  }
}

async function assertButtons(cdp, device, labels) {
  const insets = insetsFor(device);
  for (const label of labels) {
    const found = await cdp.evalExpr(`
      (() => {
        const buttons = [...document.querySelectorAll('${BAR_SEL} button')];
        const btn = buttons.find((b) => b.textContent.trim().startsWith(${JSON.stringify(label)}));
        if (!btn) return null;
        btn.dataset.verifyTarget = "true";
        return true;
      })()
    `);
    if (!found) throw new Error(`action bar button "${label}" not found`);
    const sel = '[data-verify-target="true"]';
    must(await onScreen(cdp, sel, device.width, device.height), `button "${label}" off screen`);
    must(await notCovered(cdp, sel), `button "${label}" covered`);
    const rect = await rectOf(cdp, sel);
    if (!rect) throw new Error(`button "${label}" disappeared mid-check`);
    if (rect.bottom > device.height - insets.bottom + 0.5) {
      throw new Error(
        `button "${label}" sits inside the bottom safe-area inset: ${JSON.stringify(rect)}`,
      );
    }
    if (rect.left < insets.left - 0.5 || rect.right > device.width - insets.right + 0.5) {
      throw new Error(
        `button "${label}" sits inside a side safe-area inset: ${JSON.stringify(rect)}`,
      );
    }
    await cdp.evalExpr(`document.querySelector('${sel}').removeAttribute("data-verify-target")`);
  }
}

async function assertNoDeadGap(cdp) {
  const gaps = await cdp.evalExpr(`
    (() => {
      const selectors = ['${CARD_SEL}', '[data-testid="card-area"] > p', '${BAR_SEL}'];
      const rects = selectors
        .flatMap((s) => [...document.querySelectorAll(s)])
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.height > 0 || r.width > 0)
        .sort((a, b) => a.top - b.top);
      const gaps = [];
      let bottomSoFar = -Infinity;
      for (const rect of rects) {
        if (bottomSoFar > -Infinity) gaps.push(rect.top - bottomSoFar);
        bottomSoFar = Math.max(bottomSoFar, rect.bottom);
      }
      return gaps;
    })()
  `);
  const worst = Math.max(0, ...gaps);
  if (worst > 48) throw new Error(`an empty band of ${worst}px was left above the action bar`);
}

async function assertFitsWithoutScrolling(cdp, device) {
  const measure = await cdp.evalExpr(`
    (() => {
      const main = document.querySelector("main");
      return { scrollHeight: main.scrollHeight, clientHeight: main.clientHeight };
    })()
  `);
  if (measure.scrollHeight > measure.clientHeight + 1) {
    throw new Error(
      `page needs to scroll to reach the action bar at ${device.width}x${device.height}: ${JSON.stringify(measure)}`,
    );
  }
}

async function assertFit(cdp, device) {
  if (device.height >= TALL_HEIGHT) await assertNoDeadGap(cdp);
  else await assertFitsWithoutScrolling(cdp, device);
}

async function checkSurface(
  cdp,
  device,
  { shot, label, beforeLabels, afterAction, afterLabels, checkFit = true, checkCard = false },
) {
  await assertBarAnchored(cdp, device);
  await assertButtons(cdp, device, beforeLabels);
  if (checkFit) await assertFit(cdp, device);
  if (checkCard) await assertCardContent(cdp, device);
  if (shot) await shot(`${device.label}-${label}-before`);

  await afterAction();

  await assertBarAnchored(cdp, device);
  await assertButtons(cdp, device, afterLabels);
  if (checkFit) await assertFit(cdp, device);
  if (checkCard) await assertCardContent(cdp, device);
  if (shot) await shot(`${device.label}-${label}-after`);
}

async function goToStudy(cdp, baseUrl) {
  await cdp.navigate(`${baseUrl}/study`);
  await waitFor(async () => ((await pathOf(cdp)) === "/study" ? true : null), {
    label: "navigated to /study",
  });
  await waitFor(() => cdp.evalExpr(`!!document.querySelector('${BAR_SEL}')`), {
    label: "study page rendered its action bar",
  });
}

async function revealStudyCard(cdp) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Show answer"))?.click()`,
  );
  await waitFor(
    () => cdp.evalExpr(`document.querySelectorAll('${BAR_SEL} .grid-cols-4 button').length === 4`),
    { label: "study card revealed its ratings" },
  );
}

async function goToPracticeCards(cdp, baseUrl) {
  await cdp.navigate(`${baseUrl}/practice`);
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("chosen")`), {
    label: "practice page loaded",
  });
  await waitFor(() => cdp.evalExpr(`!!document.querySelector('${BAR_SEL}')`), {
    label: "practice cards rendered its action bar",
  });
}

async function revealPracticeCard(cdp) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Show answer"))?.click()`,
  );
  await waitFor(
    () =>
      cdp.evalExpr(
        `[...document.querySelectorAll('${BAR_SEL} button')].some((b) => b.textContent.trim().startsWith("Next"))`,
      ),
    { label: "practice card revealed Next/Again soon" },
  );
}

async function checkEveryPracticeCard(cdp, baseUrl, device, shot) {
  await cdp.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await setDevice(cdp, { width: device.width, height: device.height, insets: insetsFor(device) });
  await goToPracticeCards(cdp, baseUrl);
  const total = await cdp.evalExpr(
    `Number(/(\\d+) cards? from/.exec(document.querySelector("main").textContent)?.[1])`,
  );
  if (!total) throw new Error("practice did not say how many cards are in play");

  let twoLine = 0;
  for (let index = 0; index < total; index++) {
    await revealPracticeCard(cdp);
    await assertCardContent(cdp, device);
    const stretched = await cdp.evalExpr(`
      (() => {
        const meaning = document.querySelector('${VISIBLE_CARD_SEL} .max-w-md > p.font-semibold');
        if (meaning) meaning.textContent = ${JSON.stringify(TWO_LINE_MEANING)};
        return !!meaning;
      })()
    `);
    if (stretched) {
      await assertCardContent(cdp, device);
      if (++twoLine === 1) await shot(`${device.label}-two-line-meaning`);
    }
    await cdp.evalExpr(
      `[...document.querySelectorAll('${BAR_SEL} button')].find((b) => b.textContent.trim().startsWith("Next")).click()`,
    );
    await waitFor(
      () =>
        cdp.evalExpr(
          `[...document.querySelectorAll('${BAR_SEL} button')].some((b) => b.textContent.trim().startsWith("Show answer"))`,
        ),
      { label: "next practice card is face down" },
    );
  }
  if (twoLine === 0) throw new Error("no card in play had a meaning to stretch over two lines");
  await cdp.send("Emulation.setEmulatedMedia", { features: [] });
  return total;
}

async function switchPracticeMode(cdp, label) {
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === ${JSON.stringify(label)})?.click()`,
  );
}

async function buildAndCheckSentence(cdp) {
  await waitFor(() => cdp.evalExpr(`!!document.querySelector('[aria-label="Available tiles"]')`), {
    label: "sentence tiles rendered",
  });
  await cdp.evalExpr(`
    (() => {
      const pool = [...document.querySelectorAll('[aria-label="Available tiles"] button')];
      pool[0]?.click();
    })()
  `);
  await waitFor(() => cdp.evalExpr(`!!document.querySelector('${BAR_SEL}')`), {
    label: "Check button rendered",
  });
}

async function checkSentence(cdp) {
  await cdp.evalExpr(
    `[...document.querySelectorAll('${BAR_SEL} button')].find((b) => b.textContent.trim() === "Check")?.click()`,
  );
  await waitFor(
    () =>
      cdp.evalExpr(
        `[...document.querySelectorAll('${BAR_SEL} button')].some((b) => b.textContent.trim().startsWith("Next"))`,
      ),
    { label: "Check revealed Next" },
  );
}

async function pickListeningChoice(cdp) {
  await waitFor(
    () =>
      cdp.evalExpr(
        `[...document.querySelectorAll("main button")].some((b) => /^[1-4]/.test(b.innerText.trim()))`,
      ),
    { label: "listening choices rendered" },
  );
  await cdp.evalExpr(`
    (() => {
      const btn = [...document.querySelectorAll("main button")].find((b) => /^[1-4]/.test(b.innerText.trim()));
      btn?.click();
    })()
  `);
  await waitFor(() => cdp.evalExpr(`!!document.querySelector('${BAR_SEL}')`), {
    label: "listening answered, bar rendered",
  });
}

export async function run({ cdp, log, shot, baseUrl, dataDir }) {
  await ensureUser(dataDir);
  seed(dataDir);
  await signIn(cdp, baseUrl);

  const smallest = SIZES.find((device) => device.width === 320);
  const checked = await checkEveryPracticeCard(cdp, baseUrl, smallest, shot);
  await log(`${smallest.label}: all ${checked} practice cards keep their answer inside the card`);

  for (const theme of THEMES) {
    await ensureTheme(cdp, theme);
    const withShot = theme === "light" ? shot : null;

    for (const device of SIZES) {
      await setDevice(cdp, {
        width: device.width,
        height: device.height,
        insets: insetsFor(device),
      });

      await goToStudy(cdp, baseUrl);
      await checkSurface(cdp, device, {
        shot: withShot,
        label: "study",
        beforeLabels: ["Show answer"],
        afterAction: () => revealStudyCard(cdp),
        afterLabels: ["Again", "Hard", "Good", "Easy"],
        checkCard: true,
      });

      await goToPracticeCards(cdp, baseUrl);
      await checkSurface(cdp, device, {
        shot: withShot,
        label: "practice-cards",
        beforeLabels: ["Show answer"],
        afterAction: () => revealPracticeCard(cdp),
        afterLabels: ["Next", "Again soon"],
        checkCard: true,
      });

      await switchPracticeMode(cdp, "Sentences");
      await buildAndCheckSentence(cdp);
      await checkSurface(cdp, device, {
        shot: withShot,
        label: "sentences",
        checkFit: false,
        beforeLabels: ["Check"],
        afterAction: () => checkSentence(cdp),
        afterLabels: ["Next"],
      });

      await switchPracticeMode(cdp, "Listening");
      await pickListeningChoice(cdp);
      await assertBarAnchored(cdp, device);
      await assertButtons(cdp, device, ["Next"]);

      await log(
        `${device.label} (${theme}): study, practice cards, sentences and listening all keep the action bar on screen, reachable and fully visible`,
      );
    }
  }

  await clearDevice(cdp);
}
