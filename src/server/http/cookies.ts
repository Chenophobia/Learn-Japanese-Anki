export function parseCookies(header: string | undefined): Map<string, string> {
  const cookies = new Map<string, string>();
  for (const part of (header ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    const raw = part.slice(eq + 1).trim();
    if (name === "" || cookies.has(name)) continue;
    try {
      cookies.set(name, decodeURIComponent(raw));
    } catch {
      cookies.set(name, raw);
    }
  }
  return cookies;
}

export type Theme = "light" | "dark";

const THEME_COOKIE = "theme";

const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function themeOf(cookies: Map<string, string>): Theme {
  return cookies.get(THEME_COOKIE) === "dark" ? "dark" : "light";
}

export function themeCookieHeader(theme: Theme): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${THEME_COOKIE}=${theme}; Path=/; SameSite=Lax; Max-Age=${THEME_COOKIE_MAX_AGE}${secure}`;
}

export function sessionCookieHeader(name: string, value: string, maxAge: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function clearedSessionCookieHeader(name: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}
