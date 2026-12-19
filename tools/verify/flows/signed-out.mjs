import { waitFor } from "../lib/cdp.mjs";

export async function run({ cdp, log, shot, baseUrl }) {
  await cdp.navigate(`${baseUrl}/`);
  const landed = await cdp.evalExpr("location.pathname");
  if (landed !== "/login") throw new Error(`signed-out visit to / landed on ${landed}`);
  await log("step 1: a signed-out visit to / is sent to /login");

  await waitFor(
    () =>
      cdp.evalExpr(
        `Boolean(document.querySelector('input[name="username"]') && document.querySelector('input[name="password"]') && document.querySelector('form button'))`,
      ),
    { label: "login form rendered" },
  );
  await log("step 2: the login form rendered with its two fields and button");
  await shot("01-login-form");

  const guarded = await fetch(`${baseUrl}/api/map`);
  if (guarded.status !== 401) throw new Error(`signed-out /api/map answered ${guarded.status}`);
  await log("step 3: the map API refuses a signed-out request with 401");
}
