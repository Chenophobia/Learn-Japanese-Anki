import { existsSync, readFileSync } from "node:fs";
import { z } from "zod/mini";

const overrideSchema = z.object({
  text: z.optional(z.string()),
  kana: z.optional(z.string()),
});
const overridesSchema = z.record(z.string(), overrideSchema);

export type Override = z.infer<typeof overrideSchema>;

export function loadOverrides(path: string): Record<string, Override> {
  if (!existsSync(path)) return {};
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`The overrides file ${path} is not valid JSON: ${reason}`);
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`The overrides file ${path} must hold one JSON object keyed by card text`);
  }
  for (const [key, value] of Object.entries(raw)) {
    if (!overrideSchema.safeParse(value).success) {
      throw new Error(
        `The overrides file ${path} has a bad entry for "${key}": expected an object with an optional "text" or "kana" string`,
      );
    }
  }
  return overridesSchema.parse(raw);
}
