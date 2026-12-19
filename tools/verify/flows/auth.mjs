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

async function pathOf(cdp) {
  return cdp.evalExpr("location.pathname + location.search");
}

export async function run({ cdp, log, shot, baseUrl, user }) {
  await cdp.navigate(`${baseUrl}/stats?range=30`);
  const guardedUrl = await pathOf(cdp);
  if (guardedUrl !== "/login?next=%2Fstats%3Frange%3D30") {
    throw new Error(`signed-out visit to /stats?range=30 landed on ${guardedUrl}`);
  }
  await log(`step 1: signed-out guard sent us to ${guardedUrl}`);
  await shot("01-guard-redirect");

  await fillAndSubmit(cdp, user.username, "wrong-password");
  await waitFor(
    () => cdp.evalExpr(`document.body.innerText.includes("Incorrect username or password.")`),
    {
      label: "wrong-password error shown",
    },
  );
  const keptUsername = await cdp.evalExpr(`document.querySelector('input[name="username"]').value`);
  if (keptUsername !== user.username) {
    throw new Error(`username field did not keep what was typed: ${keptUsername}`);
  }
  await log("step 2: wrong password shows the error and keeps the typed username");
  await shot("02-wrong-password");

  await fillAndSubmit(cdp, user.username, user.password);
  const afterLogin = await waitFor(
    async () => {
      const path = await pathOf(cdp);
      return path === "/stats?range=30" ? path : null;
    },
    { label: "landed back on /stats?range=30" },
  );
  await log(`step 3: signed in, landed back on ${afterLogin}`);
  await shot("03-signed-in");

  await cdp.navigate(`${baseUrl}/login`);
  const bounced = await pathOf(cdp);
  if (bounced !== "/")
    throw new Error(`step 4: /login while signed in landed on ${bounced}, not /`);
  await log("step 4: visiting /login while signed in bounces to /");

  await cdp.evalExpr(
    `[...document.querySelectorAll("button")].find((b) => b.textContent.includes("Sign out"))?.click()`,
  );
  const signedOutPath = await waitFor(
    async () => {
      const path = await pathOf(cdp);
      return path === "/login" ? path : null;
    },
    { label: "sign out redirects to /login" },
  );
  await log(`step 5: signed out, landed on ${signedOutPath}`);
  await shot("04-signed-out");

  await cdp.navigate(`${baseUrl}/`);
  const afterSignOut = await pathOf(cdp);
  if (afterSignOut !== "/login?next=%2F") {
    throw new Error(
      `step 5: / after sign-out landed on ${afterSignOut}, session was not really cleared`,
    );
  }
  await log("step 5: the session is really gone server-side after sign out");

  await cdp.send("Network.setCookie", { name: "session", value: "totally-made-up", url: baseUrl });
  await cdp.navigate(`${baseUrl}/`);
  const madeUpPath = await pathOf(cdp);
  if (madeUpPath !== "/login?next=%2F") {
    throw new Error(
      `step 6: a made-up session cookie landed on ${madeUpPath}, not the login guard`,
    );
  }
  await log("step 6: a made-up session cookie is treated as signed out");

  for (const next of ["//evil.example", "/\\evil.example", "/stats\t/evil.example"]) {
    await cdp.navigate(`${baseUrl}/login?next=${encodeURIComponent(next)}`);
    await fillAndSubmit(cdp, user.username, user.password);
    const landed = await waitFor(
      async () => {
        const path = await pathOf(cdp);
        return path === "/" ? path : null;
      },
      { label: `bad next ${JSON.stringify(next)} falls back to /` },
    );
    await log(`step 7: next=${JSON.stringify(next)} landed on ${landed}, not the off-site target`);
    await cdp.evalExpr(
      `[...document.querySelectorAll("button")].find((b) => b.textContent.includes("Sign out"))?.click()`,
    );
    await waitFor(
      async () => {
        const path = await pathOf(cdp);
        return path === "/login" ? path : null;
      },
      { label: "sign out between next checks" },
    );
  }
  await shot("05-bad-next-handled");
}
