# Every page fits an iPhone and an iPad screen

## Goal
On any iPhone or iPad, in either orientation, every page fits the screen: the top menu shows all five pages and both buttons in full, and no page is wider than the screen, so nothing shrinks or slides sideways.

## Done-check (must be able to pass or fail)
The browser emulates a touch device (mobile viewport, touch on) at these sizes in CSS pixels: 320x568, 375x667, 390x844, 430x932, 844x390 (phone on its side), 820x1180 and 1180x820 (iPad both ways). Signed in where the page needs it, in the light and the dark theme:
1. On `/login`, `/`, `/study`, `/practice`, `/stats` and `/talk` the page is no wider than the screen: the document's width equals the screen width and a sideways scroll moves nothing.
2. The top menu shows Map, Study, Practice, Stats, Talk, the theme button and Sign out, all fully on screen and on one line, at every width from 320 to 1180 (also checked at 360 and 402). The current page stays marked as it is now. Below 640 px the theme and sign-out buttons may be icons, each with an accessible name.
3. Every item in the top menu has a touch area of at least 44 by 44 px at every size, and the point at the centre of each item hits that item.
4. The page asks to cover the whole screen (the viewport meta includes `viewport-fit=cover`) and stays clear of the notch and the home indicator: with safe-area insets emulated (portrait: top 47, bottom 34; on its side: left 47, right 47, bottom 21), no menu item lies inside an inset, while the menu's background still reaches the screen's edges.
5. A quick double tap on any button never zooms the page. Pinch zoom stays allowed: the viewport meta has no `maximum-scale` and no `user-scalable=no`.
6. What the pages do is unchanged: every existing flow in `node tools/verify/drive.mjs all` still passes.

## Proof wanted
- `npm run gates` output, green.
- A new shared helper `tools/verify/lib/devices.mjs` that later flows reuse: the sizes above, a function that puts a tab into one of them (size, mobile, touch, optional safe-area insets), and checks that return what failed: page not wider than the screen, element fully on screen, element not covered (the point at its centre hits it or something inside it), touch area at least 44 by 44.
- A new flow `tools/verify/flows/responsive-shell.mjs`, passing in `node tools/verify/drive.mjs all`, that runs steps 1 to 5 and saves a screenshot of every page at 390x844, 375x667, 844x390, 820x1180 and 1180x820 into `.verify-evidence`.
- The report lists what it measured for the menu at 360, 390 and 430 px (menu width against screen width).

## Known
- Measured on 2026-12-21 at 390x844 with touch emulation: the menu's content is 425 px wide, so every signed-in page is 425 px wide on a 390 px screen and "Sign out" is cut off. It is the same at every width from about 360 to 425 px. It fits at 320 px, where Sign out is already an icon. It started when the Talk tab (LJA-19) added a fifth link. Most iPhones are 375 to 440 px wide in portrait.
- The sign-in page measured fine at every size.
- iPadOS Safari presents itself as a desktop Mac browser that has touch. Layout must not depend on the user agent.
- Headless Chrome 159 accepts `Emulation.setSafeAreaInsetsOverride` and then applies the insets even without `viewport-fit=cover`. Safari applies them only with `viewport-fit=cover`.
- The app is often used from the iPhone home screen (the web manifest says `standalone`).
- Hover styles in this Tailwind version only apply on devices that can hover, so they do not stick after a tap.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Do not touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
