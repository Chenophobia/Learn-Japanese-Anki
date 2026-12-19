import type { Theme } from "./cookies.ts";

const THEME_COLOR: Record<Theme, string> = { light: "#f6f7f8", dark: "#14171c" };

export function renderIndex(template: string, theme: Theme): string {
  return template
    .replace("__THEME_CLASS__", theme === "dark" ? "dark" : "")
    .replace("__THEME_COLOR__", THEME_COLOR[theme]);
}
