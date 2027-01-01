import { z } from "zod/mini";

export const PAGES = ["map", "study", "practice", "talk", "stats", "other"] as const;

export type Page = (typeof PAGES)[number];

const PAGE_PATHS = new Map<string, Page>([
  ["/", "map"],
  ["/study", "study"],
  ["/practice", "practice"],
  ["/talk", "talk"],
  ["/stats", "stats"],
]);

export function pageOf(path: string): Page {
  return PAGE_PATHS.get(path) ?? "other";
}

export const browserMessageSchema = z.union([
  z.strictObject({
    kind: z.literal("page"),
    page: z.enum(PAGES),
    seconds: z.number().check(z.minimum(0), z.maximum(600)),
  }),
  z.strictObject({ kind: z.literal("fault"), page: z.enum(PAGES) }),
]);

export type BrowserMessage = z.infer<typeof browserMessageSchema>;
