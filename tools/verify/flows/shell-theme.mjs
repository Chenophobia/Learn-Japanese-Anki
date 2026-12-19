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

function ariaCurrent(cdp, href) {
  return cdp.evalExpr(
    `document.querySelector('a[href=${JSON.stringify(href)}]')?.getAttribute("aria-current")`,
  );
}

function countNow(cdp) {
  return cdp.evalExpr(
    `Number(document.querySelector('[data-testid="revalidate-count"]')?.textContent)`,
  );
}

export async function run({ cdp, log, shot, baseUrl, user }) {
  await cdp.navigate(`${baseUrl}/login`);
  await fillAndSubmit(cdp, user.username, user.password);
  await waitFor(async () => ((await pathOf(cdp)) === "/" ? true : null), {
    label: "signed in and landed on /",
  });
  await log("signed in, on the course map");

  const headerText = await waitFor(
    () => cdp.evalExpr(`document.querySelector("header")?.innerText || ""`),
    { label: "header rendered" },
  );
  for (const label of ["Map", "Study", "Stats", "Sign out"]) {
    if (!headerText.includes(label)) throw new Error(`header missing ${label}: ${headerText}`);
  }
  const hasToggle = await cdp.evalExpr(`!!document.querySelector('button[aria-label*="theme"]')`);
  if (!hasToggle) throw new Error("theme toggle button not found");
  if ((await ariaCurrent(cdp, "/")) !== "page") throw new Error("Map link not marked current on /");
  await log("step 1: header shows Map/Study/Stats, theme toggle, Sign out; Map is current");

  const navMarker = await cdp.evalExpr(`(window.__navMarker = Date.now())`);
  await cdp.evalExpr(`document.querySelector('a[href="/study"]').click()`);
  await waitFor(async () => ((await pathOf(cdp)) === "/study" ? true : null), {
    label: "SPA navigation to /study",
  });
  await waitFor(async () => ((await cdp.evalExpr("document.title")) === "Study" ? true : null), {
    label: "document.title became Study",
  });
  if ((await ariaCurrent(cdp, "/study")) !== "page") {
    throw new Error("Study link not marked current after navigation");
  }
  if ((await ariaCurrent(cdp, "/")) === "page") {
    throw new Error("Map link still marked current after navigation");
  }
  const markerAfter = await cdp.evalExpr(`window.__navMarker`);
  if (markerAfter !== navMarker) throw new Error("page did a full reload during SPA navigation");
  await log("step 1: clicking Study navigated with no reload, title and aria-current updated");

  await cdp.evalExpr(`document.querySelector('button[aria-label*="theme"]').click()`);
  await waitFor(
    async () =>
      (await cdp.evalExpr("document.documentElement.className")) === "dark" ? true : null,
    { label: "html gained the dark class immediately" },
  );
  await log("step 2: toggling switched the live DOM to dark at once");

  await cdp.navigate(`${baseUrl}/study`);
  const painted = await cdp.evalExpr(
    `({ cls: document.documentElement.className, color: document.querySelector('meta[name="theme-color"]').getAttribute("content") })`,
  );
  if (painted.cls !== "dark" || painted.color !== "#14171c") {
    throw new Error(`dark theme did not survive reload: ${JSON.stringify(painted)}`);
  }
  await log("step 2: after a real reload the server painted class=dark and theme-color #14171c");
  await shot("01-dark");

  const { cookies } = await cdp.send("Network.getCookies", { urls: [baseUrl] });
  const themeCookie = cookies.find((c) => c.name === "theme");
  if (!themeCookie) throw new Error("no theme cookie set");
  if (themeCookie.sameSite !== "Lax")
    throw new Error(`theme cookie sameSite ${themeCookie.sameSite}`);
  if (themeCookie.httpOnly !== false) throw new Error("theme cookie is HttpOnly");
  const aYear = Date.now() / 1000 + 365 * 86400;
  if (Math.abs(themeCookie.expires - aYear) > 86400) {
    throw new Error(`theme cookie expires ${themeCookie.expires}, not ~1 year out`);
  }
  await log("step 2: theme cookie is SameSite=Lax, not HttpOnly, lasts ~1 year");

  await cdp.evalExpr(`document.querySelector('button[aria-label*="theme"]').click()`);
  await waitFor(
    async () => ((await cdp.evalExpr("document.documentElement.className")) === "" ? true : null),
    { label: "html dropped the dark class" },
  );
  await shot("02-light");
  await log("step 2: toggling back returned to light");

  const before = await countNow(cdp);
  await cdp.evalExpr(
    `Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange"));`,
  );
  await cdp.evalExpr(
    `Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange"));`,
  );
  await waitFor(async () => ((await countNow(cdp)) > before ? true : null), {
    label: "revalidate counter incremented after hidden -> visible",
  });
  await log("step 3: hiding then showing the tab revalidated the page");

  const afterVisible = await countNow(cdp);
  await cdp.evalExpr(
    `window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }))`,
  );
  await waitFor(async () => ((await countNow(cdp)) > afterVisible ? true : null), {
    label: "revalidate counter incremented after bfcache restore",
  });
  await log("step 3: a back-forward cache restore revalidated the page again");
}
