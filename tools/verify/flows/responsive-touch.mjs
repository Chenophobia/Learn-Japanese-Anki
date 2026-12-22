import { join } from "node:path";
import { asc, eq } from "drizzle-orm";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { connect } from "../../../src/server/db/connect.ts";
import { cards, units, userCards, users } from "../../../src/server/db/schema.ts";
import { sleep, waitFor } from "../lib/cdp.mjs";
import { clearDevice, fitsScreen, insetsFor, setDevice, touchTargetOk } from "../lib/devices.mjs";

const TOUCH_USER = { username: "verify-touch-user", password: "verify-touch-pass-123" };
const MAIN_DEVICES = [
  { width: 320, height: 568, label: "iphone-se" },
  { width: 390, height: 844, label: "iphone-12" },
  { width: 820, height: 1180, label: "ipad" },
];
const SPACING_WIDTHS = [320, 360, 375, 390, 430];
const FIT_WIDTHS = [320, 375, 390];
const NAV_LINKS = ["/", "/study", "/practice", "/stats", "/talk"];
const FLIP_SETTLE_MS = 400;
const THEME_SEL = 'header button[aria-label*="theme"]';
const SIGNOUT_SEL = 'header button[aria-label="Sign out"]';
const MOBILE_MENU_SEL = 'header summary[aria-label="More options"]';
const MOBILE_MENU_BREAKPOINT = 640;

function linkSel(href) {
  return `header nav a[href="${href}"]`;
}

function headerItemSelectors(width) {
  const utility = width < MOBILE_MENU_BREAKPOINT ? [MOBILE_MENU_SEL] : [THEME_SEL, SIGNOUT_SEL];
  return [...NAV_LINKS.map(linkSel), ...utility];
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

async function seedStudiedUser(dataDir) {
  const db = connect(join(dataDir, "app.db"));
  const [existing] = db.select().from(users).where(eq(users.username, TOUCH_USER.username)).all();
  if (!existing) {
    db.insert(users)
      .values({
        username: TOUCH_USER.username,
        passwordHash: await hashPassword(TOUCH_USER.password),
        createdAt: new Date().toISOString(),
      })
      .run();
  }
  const [user] = db.select().from(users).where(eq(users.username, TOUCH_USER.username)).all();
  const [existingCard] = db.select().from(userCards).where(eq(userCards.userId, user.id)).all();
  if (existingCard) return;

  const allUnits = db.select().from(units).orderBy(asc(units.order)).all();
  const kanaUnit = allUnits.find((unit) => unit.kind === "kana");
  const vocabUnit = allUnits.find((unit) => unit.kind === "vocab");
  if (!kanaUnit || !vocabUnit) throw new Error("seed has no kana/vocab unit to study");

  const now = new Date().toISOString();
  for (const unit of [kanaUnit, vocabUnit]) {
    const unitCards = db
      .select()
      .from(cards)
      .where(eq(cards.unitId, unit.id))
      .orderBy(asc(cards.order))
      .all()
      .slice(0, 4);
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
    }
  }
}

async function signIn(cdp, baseUrl) {
  await cdp.navigate(`${baseUrl}/login`);
  await waitFor(() => cdp.evalExpr(`!!document.querySelector('input[name="username"]')`), {
    label: "login form rendered",
  });
  await cdp.evalExpr(setReactValue('input[name="username"]', TOUCH_USER.username));
  await cdp.evalExpr(setReactValue('input[name="password"]', TOUCH_USER.password));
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
  await cdp.evalExpr(`document.querySelector(${JSON.stringify(THEME_SEL)}).click()`);
  await waitFor(async () => ((await isDark(cdp)) === (want === "dark") ? true : null), {
    label: `theme switched to ${want}`,
  });
}

async function waitForHeader(cdp) {
  await waitFor(() => cdp.evalExpr(`!!document.querySelector("header nav")`), {
    label: "header rendered",
  });
}

async function openChapterOnMap(cdp) {
  await waitFor(() => cdp.evalExpr(`!!document.querySelector("main details")`), {
    label: "map chapters rendered",
  });
  await cdp.evalExpr(`
    (() => {
      const open = document.querySelector("main details[open]");
      if (open) return;
      document.querySelector("main details summary")?.click();
    })()
  `);
  await waitFor(() => cdp.evalExpr(`!!document.querySelector("main details[open]")`), {
    label: "a chapter is open on the map",
  });
}

async function openTopicPicker(cdp) {
  await waitFor(() => cdp.evalExpr(`!!document.querySelector("main details")`), {
    label: "topic picker rendered",
  });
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

async function switchPracticeMode(cdp, label) {
  await cdp.evalExpr(`
    (() => {
      const btn = [...document.querySelectorAll("main button")].find(
        (b) => b.textContent.trim() === ${JSON.stringify(label)},
      );
      if (!btn) throw new Error("mode button not found: " + ${JSON.stringify(label)});
      btn.click();
    })()
  `);
}

async function revealStudyCard(cdp) {
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("Show answer")`), {
    label: "study card face down",
  });
  await cdp.evalExpr(
    `[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Show answer"))?.click()`,
  );
  await waitFor(
    () =>
      cdp.evalExpr(
        `document.querySelector(".text-8xl, .text-5xl, .text-3xl")?.closest("[aria-hidden]")?.getAttribute("aria-hidden") === "true" ? true : null`,
      ),
    { label: "study card revealed" },
  );
  await sleep(FLIP_SETTLE_MS);
}

async function scanTouchTargets(cdp) {
  return cdp.evalExpr(`
    (() => {
      const MIN = 43.5;
      const seen = new Set();
      const failures = [];
      const isExcluded = (el) =>
        el.closest('[data-testid="accuracy-bar"]') ||
        el.closest('[aria-hidden="true"]') ||
        el.closest("[inert]") ||
        el.closest("details:not([open])");
      const describe = (el) =>
        (el.getAttribute("aria-label") || el.textContent.trim().slice(0, 40) || el.tagName).trim();
      const candidates = [
        ...document.querySelectorAll("button, a[href]"),
        ...[...document.querySelectorAll('input[type="checkbox"]')].map((i) => i.closest("label")),
      ].filter(Boolean);
      for (const el of candidates) {
        if (seen.has(el) || isExcluded(el)) continue;
        seen.add(el);
        const inHeader = el.closest("header");
        el.scrollIntoView({ block: "center", inline: "center" });
        let r = el.getBoundingClientRect();
        if (!inHeader) {
          const headerBottom = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
          if (r.top < headerBottom) {
            window.scrollBy(0, r.top - headerBottom - 8);
            r = el.getBoundingClientRect();
          }
        }
        if (r.width === 0 && r.height === 0) continue;
        const sizeOk = r.width >= MIN && r.height >= MIN;
        const overlaps = [];
        if (r.width >= 40 && r.height >= 40) {
          const points = [
            [r.left + r.width / 2, r.top + r.height / 2, "centre"],
            [r.left + 20, r.top + r.height / 2, "left+20"],
            [r.right - 20, r.top + r.height / 2, "right-20"],
            [r.left + r.width / 2, r.top + 20, "top+20"],
            [r.left + r.width / 2, r.bottom - 20, "bottom-20"],
          ];
          for (const [x, y, name] of points) {
            const hit = document.elementFromPoint(x, y);
            if (!hit || !(hit === el || el.contains(hit))) {
              overlaps.push({ name, hitTag: hit ? hit.tagName : null });
            }
          }
        }
        if (!sizeOk || overlaps.length > 0) {
          failures.push({
            label: describe(el),
            width: Math.round(r.width * 10) / 10,
            height: Math.round(r.height * 10) / 10,
            sizeOk,
            overlaps,
          });
        }
      }
      return { checked: seen.size, failures };
    })()
  `);
}

async function assertNoFailures(cdp, context) {
  const { checked, failures } = await scanTouchTargets(cdp);
  if (failures.length > 0) {
    throw new Error(
      `${context}: ${checked} controls checked, failures: ${JSON.stringify(failures)}`,
    );
  }
  return checked;
}

async function scanMapPage(cdp, baseUrl, context) {
  await cdp.navigate(`${baseUrl}/`);
  await openChapterOnMap(cdp);
  return assertNoFailures(cdp, `${context} / (chapter open)`);
}

async function scanStudyPage(cdp, baseUrl, context, shot, shouldShot) {
  await cdp.navigate(`${baseUrl}/study`);
  await waitForHeader(cdp);
  await assertNoFailures(cdp, `${context} /study (front)`);
  await revealStudyCard(cdp);
  if (shouldShot) await shot(shouldShot);
  await assertNoFailures(cdp, `${context} /study (back)`);
}

async function scanPracticePage(cdp, baseUrl, context, shot, shouldShot) {
  await cdp.navigate(`${baseUrl}/practice`);
  await waitForHeader(cdp);
  await openTopicPicker(cdp);
  if (shouldShot) await shot(shouldShot);
  await assertNoFailures(cdp, `${context} /practice (cards, picker open)`);

  await switchPracticeMode(cdp, "Listening");
  await waitFor(() => cdp.evalExpr(`!!document.querySelector("main")`), {
    label: "listening mode rendered",
  });
  await assertNoFailures(cdp, `${context} /practice (listening, picker open)`);

  await switchPracticeMode(cdp, "Sentences");
  await waitFor(() => cdp.evalExpr(`!!document.querySelector("main")`), {
    label: "sentences mode rendered",
  });
  await assertNoFailures(cdp, `${context} /practice (sentences, picker open)`);

  await switchPracticeMode(cdp, "Cards");
}

async function scanStatsPage(cdp, baseUrl, context) {
  await cdp.navigate(`${baseUrl}/stats`);
  await waitForHeader(cdp);
  await assertNoFailures(cdp, `${context} /stats`);
}

async function headerSpacingReport(cdp) {
  return cdp.evalExpr(`
    (() => {
      const links = ${JSON.stringify(NAV_LINKS)}.map((href) =>
        document.querySelector(\`header nav a[href="\${href}"]\`),
      );
      if (links.some((a) => !a)) throw new Error("a nav link is missing");
      const rects = links.map((a) => a.getBoundingClientRect());
      const gaps = [];
      for (let i = 1; i < rects.length; i++) gaps.push(rects[i].left - rects[i - 1].right);
      return { gaps };
    })()
  `);
}

async function assertHeaderEvenlySpaced(cdp, width) {
  const { gaps } = await headerSpacingReport(cdp);
  for (const gap of gaps) {
    if (gap < 8)
      throw new Error(`at ${width}px a header gap is only ${gap.toFixed(1)}px, need >=8`);
  }
  for (let i = 1; i < gaps.length; i++) {
    const delta = Math.abs(gaps[i] - gaps[i - 1]);
    if (delta > 4) {
      throw new Error(
        `at ${width}px header gaps vary by ${delta.toFixed(1)}px, more than the 4px tolerance: ${JSON.stringify(gaps)}`,
      );
    }
  }
}

async function assertHeaderTouchTargets(cdp, width) {
  for (const selector of headerItemSelectors(width)) {
    const result = await touchTargetOk(cdp, selector);
    if (!result.ok) {
      throw new Error(`at ${width}px ${selector} is below 44x44: ${JSON.stringify(result.detail)}`);
    }
  }
}

async function assertHeaderSingleLine(cdp, width) {
  const span = await cdp.evalExpr(`
    (() => {
      const rects = ${JSON.stringify(headerItemSelectors(width))}
        .map((s) => document.querySelector(s))
        .filter(Boolean)
        .map((el) => el.getBoundingClientRect());
      const top = Math.min(...rects.map((r) => r.top));
      const bottom = Math.max(...rects.map((r) => r.bottom));
      return bottom - top;
    })()
  `);
  if (span > 56)
    throw new Error(`at ${width}px the header nav wraps onto more than one line (${span}px)`);
}

async function assertCurrentUnderline(cdp, width) {
  const detail = await cdp.evalExpr(`
    (() => {
      const current = document.querySelector('header nav a[aria-current="page"]');
      if (!current) return { found: false };
      const underline = current.querySelector("span");
      if (!underline) return { found: false };
      const linkRect = current.getBoundingClientRect();
      const lineRect = underline.getBoundingClientRect();
      return {
        found: true,
        withinLeft: lineRect.left >= linkRect.left - 0.5,
        withinRight: lineRect.right <= linkRect.right + 0.5,
      };
    })()
  `);
  if (!detail.found || !detail.withinLeft || !detail.withinRight) {
    throw new Error(
      `at ${width}px the current-page underline is not confined to its own link: ${JSON.stringify(detail)}`,
    );
  }
}

async function checkHeaderAtWidth(cdp, baseUrl, width, shot, shouldShot) {
  await setDevice(cdp, { width, height: 900, insets: { top: 0, bottom: 0 } });
  await cdp.navigate(`${baseUrl}/`);
  await waitForHeader(cdp);
  await assertHeaderEvenlySpaced(cdp, width);
  await assertHeaderTouchTargets(cdp, width);
  await assertHeaderSingleLine(cdp, width);
  await assertCurrentUnderline(cdp, width);
  if (shouldShot) await shot(shouldShot);
  if (FIT_WIDTHS.includes(width)) {
    const fit = await fitsScreen(cdp, width);
    if (!fit.ok)
      throw new Error(`page wider than the ${width}px screen: ${JSON.stringify(fit.detail)}`);
  }
}

async function checkPickerAndWeakSpotsFitAt(cdp, baseUrl, width) {
  await setDevice(cdp, { width, height: 900, insets: { top: 0, bottom: 0 } });
  await cdp.navigate(`${baseUrl}/practice`);
  await waitForHeader(cdp);
  await openTopicPicker(cdp);
  const fit = await fitsScreen(cdp, width);
  if (!fit.ok)
    throw new Error(`/practice wider than the ${width}px screen: ${JSON.stringify(fit.detail)}`);

  const wrapped = await cdp.evalExpr(`
    (() => {
      const spans = [...document.querySelectorAll("main details .truncate")];
      return spans
        .filter((el) => el.scrollHeight > el.clientHeight + 1 || getComputedStyle(el).whiteSpace !== "nowrap")
        .map((el) => el.textContent.trim());
    })()
  `);
  if (wrapped.length > 0) {
    throw new Error(
      `at ${width}px some topic/chapter names wrap instead of ellipsis: ${JSON.stringify(wrapped)}`,
    );
  }
}

async function checkDesktopMouseLayout(cdp, baseUrl) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1180,
    height: 820,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await cdp.navigate(`${baseUrl}/`);
  await waitForHeader(cdp);
  const order = await cdp.evalExpr(`
    [...document.querySelectorAll("header nav a[href]")]
      .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
      .map((a) => a.textContent.trim())
  `);
  const expected = ["Map", "Study", "Practice", "Stats", "Talk"];
  if (JSON.stringify(order) !== JSON.stringify(expected)) {
    throw new Error(`at 1180x820 with a mouse, nav order changed: ${JSON.stringify(order)}`);
  }
  await assertHeaderTouchTargets(cdp, 1180);
  await clearDevice(cdp);
}

const SIGN_IN_SEL = 'form button[type="submit"]';
const REMEMBER_ROW_SEL = 'label:has(input[name="remember"])';

async function goToLoginForm(cdp, baseUrl) {
  await cdp.navigate(`${baseUrl}/login`);
  await waitFor(() => cdp.evalExpr(`!!document.querySelector('input[name="username"]')`), {
    label: "login form rendered",
  });
}

async function checkLoginTouchTargets(cdp, baseUrl, width, height) {
  await setDevice(cdp, { width, height, insets: { top: 0, bottom: 0 } });
  await sleep(200);
  try {
    await goToLoginForm(cdp, baseUrl);
  } catch {
    await goToLoginForm(cdp, baseUrl);
  }
  for (const selector of [SIGN_IN_SEL, REMEMBER_ROW_SEL]) {
    const size = await touchTargetOk(cdp, selector);
    if (!size.ok) {
      throw new Error(
        `/login ${selector} below 44px tall at ${width}px: ${JSON.stringify(size.detail)}`,
      );
    }
    const hit = await cdp.evalExpr(`
      (() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        const r = el.getBoundingClientRect();
        const target = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return target === el || el.contains(target);
      })()
    `);
    if (!hit) throw new Error(`/login ${selector} is covered at its centre at ${width}px`);
  }
}

const LOGIN_SIZES = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
];

async function checkLoginAtAllSizes(cdp, baseUrl, shot) {
  for (const { width, height } of LOGIN_SIZES) {
    await checkLoginTouchTargets(cdp, baseUrl, width, height);
    if (width === 390) await shot("login-sign-in-390x844");
  }
}

async function checkTalkAudioControls(cdp, baseUrl) {
  await cdp.navigate(`${baseUrl}/talk`);
  await waitForHeader(cdp);
  const hasToggle = await cdp.evalExpr(
    `!!document.querySelector('button[aria-label^="Automatic sound"]')`,
  );
  if (hasToggle) {
    const result = await touchTargetOk(cdp, 'button[aria-label^="Automatic sound"]');
    if (!result.ok)
      throw new Error(`/talk automatic sound toggle below 44x44: ${JSON.stringify(result.detail)}`);
  }
  const hasSpeaker = await cdp.evalExpr(
    `!!document.querySelector('button[aria-label="Play sound"]')`,
  );
  if (hasSpeaker) {
    const result = await touchTargetOk(cdp, 'button[aria-label="Play sound"]');
    if (!result.ok)
      throw new Error(`/talk speaker button below 44x44: ${JSON.stringify(result.detail)}`);
  }
}

export async function run({ cdp, log, shot, baseUrl, dataDir }) {
  await seedStudiedUser(dataDir);
  await signIn(cdp, baseUrl);

  for (const theme of ["light", "dark"]) {
    await ensureTheme(cdp, theme);
    for (const device of MAIN_DEVICES) {
      await setDevice(cdp, { ...device, insets: insetsFor({ ...device, landscape: false }) });
      const context = `${device.label} (${theme})`;
      const wantsShots = theme === "light" && (device.width === 390 || device.width === 820);
      const studyShot = wantsShots ? `study-back-${device.width}x${device.height}` : null;
      const pickerShot = wantsShots ? `picker-open-${device.width}x${device.height}` : null;

      await scanMapPage(cdp, baseUrl, context);
      await log(`${context}: / (chapter open) checked`);
      await scanStudyPage(cdp, baseUrl, context, shot, studyShot);
      await log(`${context}: /study (front and back) checked`);
      await scanPracticePage(cdp, baseUrl, context, shot, pickerShot);
      await log(`${context}: /practice (cards, listening, sentences) checked`);
      await scanStatsPage(cdp, baseUrl, context);
      await log(
        `${context}: every button, link, checkbox and toggle checked meets 44x44 with no overlap`,
      );
      await clearDevice(cdp);
      await cdp.navigate(`${baseUrl}/`);
      await waitForHeader(cdp);
    }
  }

  await checkTalkAudioControls(cdp, baseUrl);
  await log("step 2: the automatic sound toggle and speaker buttons meet 44x44 on /talk too");

  for (const width of SPACING_WIDTHS) {
    const shouldShot = [320, 375, 430].includes(width) ? `top-menu-${width}` : null;
    await checkHeaderAtWidth(cdp, baseUrl, width, shot, shouldShot);
    await log(`header at ${width}px checked`);
  }
  await log(
    `step 5: at ${SPACING_WIDTHS.join(", ")}px the five page names are evenly spaced, every menu item keeps 44x44, and the menu stays on one line`,
  );

  for (const width of FIT_WIDTHS) {
    await checkPickerAndWeakSpotsFitAt(cdp, baseUrl, width);
    await log(`picker fit at ${width}px checked`);
  }
  await log(`step 4: at ${FIT_WIDTHS.join(", ")}px the topic picker fits with no cut-off names`);

  await checkDesktopMouseLayout(cdp, baseUrl);
  await log("step 6: at 1180x820 with a mouse the header keeps today's layout and control order");

  await checkLoginAtAllSizes(cdp, baseUrl, shot);
  await log(
    "step 5 (login): Sign in and the Keep me signed in row are each at least 44px tall and hit at their centre, at 320x568, 390x844 and 820x1180",
  );

  await clearDevice(cdp);
}
