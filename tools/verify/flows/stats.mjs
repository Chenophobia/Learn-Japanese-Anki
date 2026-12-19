import { join } from "node:path";
import { eq } from "drizzle-orm";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { connect } from "../../../src/server/db/connect.ts";
import { users } from "../../../src/server/db/schema.ts";
import { nextQueueItem, recordReview } from "../../../src/server/queue.ts";
import { Rating } from "../../../src/server/scheduler.ts";
import { userStats } from "../../../src/server/stats.ts";
import { MIN_LABEL_COLUMNS } from "../../../src/shared/heatmap.ts";
import { waitFor } from "../lib/cdp.mjs";

const EXPECTED_CHAPTERS = 11;
const HEATMAP_WEEKS = 53;
const STATS_USER = { username: "verify-stats-user", password: "verify-stats-pass-123" };

async function ensureStatsUser(dataDir) {
  const db = connect(join(dataDir, "app.db"));
  const [existing] = db.select().from(users).where(eq(users.username, STATS_USER.username)).all();
  if (existing) return;
  db.insert(users)
    .values({
      username: STATS_USER.username,
      passwordHash: await hashPassword(STATS_USER.password),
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

async function signInAndGoToStats(cdp, baseUrl, user) {
  await cdp.navigate(`${baseUrl}/login`);
  await cdp.evalExpr(setReactValue('input[name="username"]', user.username));
  await cdp.evalExpr(setReactValue('input[name="password"]', user.password));
  await cdp.evalExpr(`document.querySelector("form").requestSubmit()`);
  await waitFor(async () => ((await cdp.evalExpr("location.pathname")) === "/" ? true : null), {
    label: "signed in, landed on /",
  });
  await cdp.navigate(`${baseUrl}/stats`);
  await waitFor(
    async () => ((await cdp.evalExpr("location.pathname")) === "/stats" ? true : null),
    { label: "navigated to /stats" },
  );
}

function readTile(cdp, label) {
  return cdp.evalExpr(`
    (() => {
      const tile = [...document.querySelectorAll('[data-testid="stat-tile"]')]
        .find((t) => t.dataset.label === ${JSON.stringify(label)});
      if (!tile) return null;
      return {
        value: tile.querySelector(".text-2xl")?.textContent.trim(),
        caption: tile.querySelector(".text-xs:last-child")?.textContent.trim(),
      };
    })()
  `);
}

async function assertFreshState(cdp, log, shot) {
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("Your progress")`), {
    label: '"Your progress" heading rendered',
  });

  const emptyLine = await cdp.evalExpr(
    `document.querySelector("h1")?.nextElementSibling?.textContent.trim()`,
  );
  if (!emptyLine || /learned so far/.test(emptyLine)) {
    throw new Error(`expected an empty-state line before any reviews, got: ${emptyLine}`);
  }

  const streak = await waitFor(() => readTile(cdp, "Day streak"), { label: "day streak tile" });
  if (streak.value !== "0" || streak.caption !== "Study today to start one") {
    throw new Error(`fresh streak tile wrong: ${JSON.stringify(streak)}`);
  }

  const retention = await readTile(cdp, "Retention");
  if (retention.value !== "—" || retention.caption !== "Not enough graduated reviews yet") {
    throw new Error(`fresh retention tile wrong: ${JSON.stringify(retention)}`);
  }

  for (const label of ["Learned", "Mature", "Young", "Due today", "Due tomorrow"]) {
    const tile = await readTile(cdp, label);
    if (tile.value !== "0") throw new Error(`fresh "${label}" tile should be 0, got ${tile.value}`);
  }

  await log(
    `step 1: fresh user shows the empty state (${JSON.stringify(emptyLine)}), streak 0, retention —, all five tiles at 0`,
  );
  await shot("01-fresh");
}

function rateOneCard(dataDir, username) {
  const db = connect(join(dataDir, "app.db"));
  const [dbUser] = db.select().from(users).where(eq(users.username, username)).all();
  const item = nextQueueItem(db, dbUser.id);
  if (!item) throw new Error("no queue item available for the verify user");
  recordReview(db, dbUser.id, item.cardId, Rating.Good);
  return userStats(db, dbUser.id);
}

async function assertAfterOneRating(cdp, log, shot, dataDir, username) {
  const dbStats = rateOneCard(dataDir, username);

  await cdp.evalExpr(
    `Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange"));`,
  );
  await cdp.evalExpr(
    `Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange"));`,
  );

  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("1 card learned so far")`), {
    label: '"1 card learned so far" (singular) shown',
  });

  const streak = await readTile(cdp, "Day streak");
  if (streak.value !== "1" || streak.caption !== "First day — keep it up") {
    throw new Error(`streak-of-1 tile wrong: ${JSON.stringify(streak)}`);
  }

  for (const [label, key] of [
    ["Learned", "learned"],
    ["Mature", "mature"],
    ["Young", "young"],
    ["Due today", "dueToday"],
    ["Due tomorrow", "dueTomorrow"],
  ]) {
    const tile = await readTile(cdp, label);
    if (Number(tile.value) !== dbStats[key]) {
      throw new Error(`"${label}" tile ${tile.value} does not match db value ${dbStats[key]}`);
    }
  }

  await log(
    `step 2: after one rating, "1 card learned so far" (singular) shown, streak 1 "First day — keep it up", tiles match the database (${JSON.stringify(dbStats)})`,
  );
  await shot("02-one-rating");
}

async function assertHeatmapDesktop(cdp, log, shot) {
  const columnCount = await cdp.evalExpr(
    `document.querySelectorAll('[data-testid="heatmap-column"]').length`,
  );
  if (columnCount !== HEATMAP_WEEKS) {
    throw new Error(`expected ${HEATMAP_WEEKS} heatmap columns, found ${columnCount}`);
  }
  const cellCount = await cdp.evalExpr(
    `document.querySelectorAll('[data-testid="heatmap-cell"]').length`,
  );
  if (cellCount !== HEATMAP_WEEKS * 7) {
    throw new Error(`expected ${HEATMAP_WEEKS * 7} heatmap cells, found ${cellCount}`);
  }

  const lastCellDate = await cdp.evalExpr(
    `[...document.querySelectorAll('[data-testid="heatmap-cell"]')].at(-1)?.dataset.date`,
  );
  const lastWeekday = new Date(`${lastCellDate}T00:00:00Z`).getUTCDay();
  if (lastWeekday !== 6) throw new Error(`grid does not end on a Saturday: ${lastCellDate}`);

  const todayCells = await cdp.evalExpr(
    `[...document.querySelectorAll('[data-testid="heatmap-cell"][data-today="true"]')].length`,
  );
  if (todayCells !== 1)
    throw new Error(`expected exactly one ringed "today" cell, found ${todayCells}`);
  const todayRinged = await cdp.evalExpr(
    `document.querySelector('[data-testid="heatmap-cell"][data-today="true"]')?.className.includes("ring-accent")`,
  );
  if (!todayRinged) throw new Error("today's cell is not visually ringed");

  const weekdayLabels = await cdp.evalExpr(
    `[...document.querySelectorAll('[data-testid="heatmap-weekday"]')].map((s) => s.textContent.trim())`,
  );
  if (JSON.stringify(weekdayLabels) !== JSON.stringify(["", "Mon", "", "Wed", "", "Fri", ""])) {
    throw new Error(`weekday labels not Mon/Wed/Fri: ${weekdayLabels.join(",")}`);
  }

  const monthLabels = await cdp.evalExpr(
    `[...document.querySelectorAll('[data-testid="heatmap-month"]')].map((s) => s.textContent.trim())`,
  );
  const labelledColumns = monthLabels.flatMap((text, i) => (text ? [i] : []));
  for (let i = 1; i < labelledColumns.length; i++) {
    if (labelledColumns[i] - labelledColumns[i - 1] < MIN_LABEL_COLUMNS) {
      throw new Error(
        `month labels overlap at columns ${labelledColumns[i - 1]},${labelledColumns[i]}`,
      );
    }
  }
  if (labelledColumns.length === 0) throw new Error("no month labels rendered");

  const legendText = await cdp.evalExpr(
    `document.body.innerText.includes("Less") && document.body.innerText.includes("More")`,
  );
  if (!legendText) throw new Error("Less/More legend not rendered");
  const swatchCount = await cdp.evalExpr(
    `document.querySelectorAll('[data-testid="heatmap-legend-swatch"]').length`,
  );
  if (swatchCount !== 5) throw new Error(`expected 5 legend swatches, found ${swatchCount}`);

  const summary = await cdp.evalExpr(
    `document.querySelector('[data-testid="heatmap-summary"]')?.textContent`,
  );
  if (!/review/i.test(summary ?? "")) throw new Error(`screen-reader summary missing: ${summary}`);

  await log(
    `step 3 (desktop): ${columnCount} columns of 7 days ending on a Saturday, today ringed, Mon/Wed/Fri row labels, ${labelledColumns.length} non-overlapping month labels, Less/More legend, sr-only summary present`,
  );
  await shot("03-heatmap-desktop");
}

async function assertHeatmapNarrow(cdp, log, shot) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 375,
    height: 800,
    deviceScaleFactor: 1,
    mobile: true,
  });
  const href = await cdp.evalExpr("location.href");
  await cdp.navigate(href);
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("Your progress")`), {
    label: "stats page reloaded at 375px",
  });

  const scroll = await waitFor(
    () =>
      cdp.evalExpr(`
        (() => {
          const el = document.querySelector('[data-testid="heatmap-scroll"]');
          if (!el || el.scrollWidth <= el.clientWidth) return null;
          return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, scrollLeft: el.scrollLeft };
        })()
      `),
    { label: "heatmap scroll container is wider than the viewport" },
  );
  const maxScroll = scroll.scrollWidth - scroll.clientWidth;
  if (Math.abs(scroll.scrollLeft - maxScroll) > 4) {
    throw new Error(`heatmap did not start scrolled to the right edge: ${JSON.stringify(scroll)}`);
  }

  await log(
    `step 3 (375px): heatmap scrolls sideways (scrollWidth ${scroll.scrollWidth} > clientWidth ${scroll.clientWidth}) and starts at the right edge (scrollLeft ${scroll.scrollLeft})`,
  );
  await shot("04-heatmap-375px");

  await cdp.send("Emulation.clearDeviceMetricsOverride", {});
}

async function assertByChapter(cdp, log, shot) {
  const chapterCount = await cdp.evalExpr(
    `document.querySelectorAll('[data-testid="chapter-row"]').length`,
  );
  if (chapterCount !== EXPECTED_CHAPTERS) {
    throw new Error(`expected ${EXPECTED_CHAPTERS} chapters, found ${chapterCount}`);
  }

  const openCount = await cdp.evalExpr(
    `[...document.querySelectorAll('[data-testid="chapter-row"]')].filter((d) => d.open).length`,
  );
  if (openCount !== 1)
    throw new Error(`expected exactly 1 started (open) chapter, found ${openCount}`);

  const untouchedMessages = await cdp.evalExpr(
    `[...document.querySelectorAll('[data-testid="chapter-row"]')]
      .filter((d) => !d.open)
      .map((d) => d.textContent.includes("No cards started in this chapter yet."))`,
  );
  if (!untouchedMessages.every(Boolean)) {
    throw new Error("an untouched chapter is missing its placeholder message");
  }

  const openUnitCount = await cdp.evalExpr(
    `document.querySelector('[data-testid="chapter-row"][open]')?.querySelectorAll("li").length`,
  );
  if (openUnitCount !== 1) {
    throw new Error(
      `the started chapter should list exactly its 1 started unit, found ${openUnitCount}`,
    );
  }

  await log(
    `step 4: all ${chapterCount} chapters listed, exactly 1 started chapter open with its 1 started unit, the other ${chapterCount - 1} read "No cards started in this chapter yet."`,
  );
  await shot("05-by-chapter");
}

export async function run({ cdp, log, shot, baseUrl, dataDir }) {
  await ensureStatsUser(dataDir);
  await signInAndGoToStats(cdp, baseUrl, STATS_USER);
  await assertFreshState(cdp, log, shot);
  await assertAfterOneRating(cdp, log, shot, dataDir, STATS_USER.username);
  await assertHeatmapDesktop(cdp, log, shot);
  await assertHeatmapNarrow(cdp, log, shot);
  await assertByChapter(cdp, log, shot);
}
