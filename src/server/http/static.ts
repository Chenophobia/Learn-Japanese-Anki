import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";

const TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".m4a": "audio/mp4",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".woff2": "font/woff2",
};

const IMMUTABLE_TYPES = new Set([".m4a"]);

export type Asset = { body: Buffer; type: string; immutable: boolean };

export function parseRange(
  header: string | undefined,
  size: number,
): { start: number; end: number } | null {
  const match = header ? /^bytes=(\d*)-(\d*)$/.exec(header) : null;
  if (!match) return null;
  const [, startText, endText] = match;
  if (startText === "" && endText === "") return null;
  const start = startText === "" ? size - Number(endText) : Number(startText);
  const end = endText === "" ? size - 1 : Math.min(Number(endText), size - 1);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end) return null;
  return { start, end };
}

export async function readAsset(clientDir: string, pathname: string): Promise<Asset | null> {
  if (pathname === "/" || pathname.endsWith("/") || pathname === "/index.html") return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const root = normalize(clientDir) + sep;
  const file = normalize(join(clientDir, decoded));
  if (!file.startsWith(root)) return null;
  try {
    const info = await stat(file);
    if (!info.isFile()) return null;
  } catch {
    return null;
  }
  const type = extname(file);
  return {
    body: await readFile(file),
    type: TYPES[type] ?? "application/octet-stream",
    immutable: decoded.startsWith("/assets/") || IMMUTABLE_TYPES.has(type),
  };
}
