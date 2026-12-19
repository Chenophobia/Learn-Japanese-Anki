const PUBLIC_PATHS = new Set(["/login"]);

export function routeForSession(
  pathname: string,
  search: string,
  authenticated: boolean,
): string | null {
  const isPublic = PUBLIC_PATHS.has(pathname);
  if (!authenticated && !isPublic) {
    return `/login?next=${encodeURIComponent(`${pathname}${search}`)}`;
  }
  if (authenticated && isPublic) {
    return "/";
  }
  return null;
}
