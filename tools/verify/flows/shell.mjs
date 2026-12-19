import { waitFor } from "../lib/cdp.mjs";

export async function run({ cdp, log, shot, baseUrl }) {
  await cdp.navigate(`${baseUrl}/`);
  const text = await waitFor(
    () => cdp.evalExpr(`document.querySelector("#root")?.innerText.trim() || ""`),
    {
      label: "React rendered into #root",
    },
  );
  await log(`root text: ${JSON.stringify(text.slice(0, 80))}`);
  const icons = await cdp.evalExpr(
    `[...document.querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"],link[rel="manifest"]')].map((l) => l.getAttribute("href"))`,
  );
  for (const href of icons) {
    const res = await fetch(`${baseUrl}${href}`);
    if (!res.ok) throw new Error(`${href} answered ${res.status}`);
  }
  await log(`icons and manifest all answer 200: ${icons.join(", ")}`);
  await shot("01-loaded");
}
