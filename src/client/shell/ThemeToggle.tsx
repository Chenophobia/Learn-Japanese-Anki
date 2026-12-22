import { useState } from "react";

type Theme = "light" | "dark";

const THEME_COLOR: Record<Theme, string> = { light: "#f6f7f8", dark: "#14171c" };

export function readTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function applyTheme(next: Theme): void {
  document.documentElement.classList.toggle("dark", next === "dark");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_COLOR[next]);
  void fetch("/api/theme", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ theme: next }),
  });
}

export function ThemeToggle() {
  const [current, setCurrent] = useState<Theme>(readTheme);

  function toggle() {
    const next: Theme = current === "dark" ? "light" : "dark";
    setCurrent(next);
    applyTheme(next);
  }

  const label = current === "dark" ? "Switch to light theme" : "Switch to dark theme";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="text-ink-muted hover:text-ink focus-visible:ring-accent relative grid h-11 w-11 shrink-0 place-items-center rounded-md transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/10"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={`absolute h-5 w-5 transition-all duration-200 ${
          current === "dark" ? "scale-0 rotate-90 opacity-0" : ""
        }`}
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={`absolute h-5 w-5 transition-all duration-200 ${
          current === "light" ? "scale-0 -rotate-90 opacity-0" : ""
        }`}
      >
        <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />
      </svg>
    </button>
  );
}
