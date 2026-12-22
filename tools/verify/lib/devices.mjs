export const PORTRAIT_INSETS = { top: 47, bottom: 34 };
export const LANDSCAPE_INSETS = { left: 47, right: 47, bottom: 21 };

export const DEVICES = [
  { width: 320, height: 568, label: "iphone-se-portrait", landscape: false },
  { width: 375, height: 667, label: "iphone-8-portrait", landscape: false },
  { width: 390, height: 844, label: "iphone-12-portrait", landscape: false },
  { width: 430, height: 932, label: "iphone-max-portrait", landscape: false },
  { width: 667, height: 375, label: "iphone-8-landscape", landscape: true },
  { width: 844, height: 390, label: "iphone-12-landscape", landscape: true },
  { width: 820, height: 1180, label: "ipad-portrait", landscape: false },
  { width: 1180, height: 820, label: "ipad-landscape", landscape: true },
];

export function insetsFor(device) {
  return device.landscape ? LANDSCAPE_INSETS : PORTRAIT_INSETS;
}

export async function setDevice(cdp, { width, height, insets }) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  if (insets) {
    await cdp.send("Emulation.setSafeAreaInsetsOverride", {
      insets: {
        top: insets.top ?? 0,
        bottom: insets.bottom ?? 0,
        left: insets.left ?? 0,
        right: insets.right ?? 0,
      },
    });
  }
}

export async function clearDevice(cdp) {
  await cdp.send("Emulation.clearDeviceMetricsOverride", {});
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: {} });
}

export async function fitsScreen(cdp, width) {
  const measure = await cdp.evalExpr(`
    (() => {
      const doc = document.documentElement;
      const startX = window.scrollX;
      window.scrollTo(2000, window.scrollY);
      const movedX = window.scrollX;
      window.scrollTo(startX, window.scrollY);
      return {
        scrollWidth: doc.scrollWidth,
        clientWidth: doc.clientWidth,
        innerWidth: window.innerWidth,
        movedX,
      };
    })()
  `);
  const widthMatches = width === undefined || Math.abs(measure.clientWidth - width) <= 1;
  const ok = measure.scrollWidth <= measure.clientWidth + 1 && measure.movedX === 0 && widthMatches;
  return { ok, detail: { ...measure, expectedWidth: width } };
}

export async function onScreen(cdp, selector, width, height) {
  const rect = await cdp.evalExpr(`
    (() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { found: false };
      const r = el.getBoundingClientRect();
      return { found: true, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    })()
  `);
  if (!rect.found) return { ok: false, detail: { selector, found: false } };
  const ok =
    rect.left >= -0.5 &&
    rect.top >= -0.5 &&
    rect.right <= width + 0.5 &&
    rect.bottom <= height + 0.5;
  return { ok, detail: { selector, ...rect, width, height } };
}

export async function notCovered(cdp, selector) {
  const hit = await cdp.evalExpr(`
    (() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { found: false };
      const r = el.getBoundingClientRect();
      const cx = r.x + r.width / 2;
      const cy = r.y + r.height / 2;
      const target = document.elementFromPoint(cx, cy);
      return {
        found: true,
        cx,
        cy,
        contains: target === el || el.contains(target),
        hitTag: target ? target.tagName : null,
      };
    })()
  `);
  if (!hit.found) return { ok: false, detail: { selector, found: false } };
  return { ok: hit.contains, detail: { selector, ...hit } };
}

export async function touchTargetOk(cdp, selector) {
  const size = await cdp.evalExpr(`
    (() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { found: false };
      const r = el.getBoundingClientRect();
      return { found: true, width: r.width, height: r.height };
    })()
  `);
  if (!size.found) return { ok: false, detail: { selector, found: false } };
  const ok = size.width >= 43.5 && size.height >= 43.5;
  return { ok, detail: { selector, ...size } };
}
