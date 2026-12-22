import { waitFor } from "../lib/cdp.mjs";
import {
  clearDevice,
  DEVICES,
  fitsScreen,
  insetsFor,
  notCovered,
  onScreen,
  setDevice,
  touchTargetOk,
} from "../lib/devices.mjs";

const AUTHED_PAGES = ["/", "/study", "/practice", "/stats", "/talk"];
const NAV_LINKS = ["/", "/study", "/practice", "/stats", "/talk"];
const THEME_SEL = 'header button[aria-label*="theme"]';
const SIGNOUT_SEL = 'header button[aria-label="Sign out"]';
const MOBILE_MENU_SEL = 'header summary[aria-label="More options"]';
const MOBILE_MENU_BREAKPOINT = 640;
const THEMES = ["light", "dark"];
const SHOT_SIZES = new Set(["390x844", "375x667", "844x390", "820x1180", "1180x820"]);

function linkSel(href) {
  return `header nav a[href="${href}"]`;
}

function navItemSelectors(device) {
  const utility =
    device.width < MOBILE_MENU_BREAKPOINT ? [MOBILE_MENU_SEL] : [THEME_SEL, SIGNOUT_SEL];
  return [...NAV_LINKS.map(linkSel), ...utility];
}

function slugOf(page) {
  return page === "/" ? "map" : page.slice(1);
}

function must(result, label) {
  if (!result.ok) throw new Error(`${label}: ${JSON.stringify(result.detail)}`);
}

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
  await waitFor(() => cdp.evalExpr(`!!document.querySelector('input[name="username"]')`), {
    label: "login form rendered",
  });
  await cdp.evalExpr(setReactValue('input[name="username"]', user.username));
  await cdp.evalExpr(setReactValue('input[name="password"]', user.password));
  await cdp.evalExpr(`document.querySelector("form").requestSubmit()`);
  await waitFor(async () => ((await cdp.evalExpr("location.pathname")) === "/" ? true : null), {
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

async function waitForPage(cdp, page) {
  if (page === "/login") {
    await waitFor(() => cdp.evalExpr(`!!document.querySelector('input[name="username"]')`), {
      label: "login form rendered",
    });
    return;
  }
  await waitForHeader(cdp);
}

async function assertViewportAllowsZoom(cdp) {
  const content = await cdp.evalExpr(
    `document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? ""`,
  );
  if (/maximum-scale/.test(content) || /user-scalable/.test(content)) {
    throw new Error(`viewport meta blocks pinch zoom: ${JSON.stringify(content)}`);
  }
}

async function logMenuWidths(cdp, log, baseUrl) {
  for (const width of [360, 390, 430]) {
    await setDevice(cdp, { width, height: 900 });
    await cdp.navigate(`${baseUrl}/`);
    await waitForHeader(cdp);
    const measure = await cdp.evalExpr(`
      (() => {
        const nav = document.querySelector("header nav");
        return { menu: nav.scrollWidth, screen: document.documentElement.clientWidth };
      })()
    `);
    await log(
      `menu fit at ${width}px: menu content ${measure.menu}px vs screen ${measure.screen}px`,
    );
  }
  await clearDevice(cdp);
}

async function assertSingleLine(cdp, selectors) {
  const span = await cdp.evalExpr(`
    (() => {
      const rects = ${JSON.stringify(selectors)}
        .map((s) => document.querySelector(s))
        .filter(Boolean)
        .map((el) => el.getBoundingClientRect());
      const top = Math.min(...rects.map((r) => r.top));
      const bottom = Math.max(...rects.map((r) => r.bottom));
      return { lineSpan: bottom - top, count: rects.length };
    })()
  `);
  if (span.lineSpan > 56)
    throw new Error(`nav items wrapped onto more than one line: ${JSON.stringify(span)}`);
}

async function assertClearOfInsets(cdp, selectors, insets, width, height) {
  const violations = await cdp.evalExpr(`
    (() => {
      const insets = ${JSON.stringify(insets)};
      const width = ${width};
      const height = ${height};
      const bad = [];
      for (const s of ${JSON.stringify(selectors)}) {
        const el = document.querySelector(s);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (insets.top && r.top < insets.top - 0.5) bad.push({ s, edge: "top", at: r.top });
        if (insets.bottom && r.bottom > height - insets.bottom + 0.5) {
          bad.push({ s, edge: "bottom", at: r.bottom });
        }
        if (insets.left && r.left < insets.left - 0.5) bad.push({ s, edge: "left", at: r.left });
        if (insets.right && r.right > width - insets.right + 0.5) {
          bad.push({ s, edge: "right", at: r.right });
        }
      }
      return bad;
    })()
  `);
  if (violations.length > 0) {
    throw new Error(`nav items inside a safe-area inset: ${JSON.stringify(violations)}`);
  }
}

async function assertHeaderSpansEdges(cdp, width) {
  const rect = await cdp.evalExpr(`
    (() => {
      const r = document.querySelector("header").getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top };
    })()
  `);
  if (Math.abs(rect.left) > 0.5 || Math.abs(rect.top) > 0.5 || Math.abs(rect.right - width) > 0.5) {
    throw new Error(
      `header does not reach the screen edges: ${JSON.stringify({ ...rect, width })}`,
    );
  }
}

async function assertCurrent(cdp, page) {
  const marked = await cdp.evalExpr(
    `document.querySelectorAll('header nav a[aria-current="page"]').length`,
  );
  if (marked !== 1) throw new Error(`expected exactly one current nav link, found ${marked}`);
  const value = await cdp.evalExpr(
    `document.querySelector(${JSON.stringify(linkSel(page))})?.getAttribute("aria-current")`,
  );
  if (value !== "page") throw new Error(`${page} is not marked aria-current="page", got ${value}`);
}

async function assertNav(cdp, device) {
  const selectors = navItemSelectors(device);
  const insets = insetsFor(device);
  for (const selector of selectors) {
    const present = await cdp.evalExpr(`!!document.querySelector(${JSON.stringify(selector)})`);
    if (!present) throw new Error(`nav item missing: ${selector}`);
    must(
      await onScreen(cdp, selector, device.width, device.height),
      `nav item off screen ${selector}`,
    );
    must(await touchTargetOk(cdp, selector), `nav item below 44px ${selector}`);
    must(await notCovered(cdp, selector), `nav item covered ${selector}`);
  }
  await assertSingleLine(cdp, selectors);
  await assertClearOfInsets(cdp, selectors, insets, device.width, device.height);
  await assertHeaderSpansEdges(cdp, device.width);
}

async function checkPage(cdp, shot, baseUrl, device, theme, page) {
  await cdp.navigate(`${baseUrl}${page}`);
  await waitForPage(cdp, page);
  must(await fitsScreen(cdp, device.width), `page wider than the screen at ${page}`);
  if (page !== "/login") {
    await assertNav(cdp, device);
    await assertCurrent(cdp, page);
  }
  if (theme === "light" && SHOT_SIZES.has(`${device.width}x${device.height}`)) {
    await shot(`${device.label}-${slugOf(page)}`);
  }
}

export async function run({ cdp, log, shot, baseUrl, user }) {
  await signIn(cdp, baseUrl, user);

  await cdp.navigate(`${baseUrl}/login`);
  await assertViewportAllowsZoom(cdp);
  await log(
    "step 5: viewport meta has no maximum-scale and no user-scalable, so pinch zoom stays allowed",
  );

  await logMenuWidths(cdp, log, baseUrl);

  for (const theme of THEMES) {
    await cdp.navigate(`${baseUrl}/`);
    await waitForHeader(cdp);
    await ensureTheme(cdp, theme);

    await cdp.evalExpr('fetch("/logout", { method: "POST" }).then(() => true)');
    for (const device of DEVICES) {
      await setDevice(cdp, {
        width: device.width,
        height: device.height,
        insets: insetsFor(device),
      });
      await checkPage(cdp, shot, baseUrl, device, theme, "/login");
    }

    await signIn(cdp, baseUrl, user);
    for (const device of DEVICES) {
      await setDevice(cdp, {
        width: device.width,
        height: device.height,
        insets: insetsFor(device),
      });
      for (const page of AUTHED_PAGES) {
        await checkPage(cdp, shot, baseUrl, device, theme, page);
      }
      await log(
        `${device.label} (${theme}): every page fits ${device.width}x${device.height}, the full menu sits on screen with 44px targets, and nothing lies under a safe-area inset`,
      );
    }
  }
  await clearDevice(cdp);
}
