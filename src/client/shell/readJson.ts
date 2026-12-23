import type { z } from "zod/mini";

export const ANSWER_LIMIT_MS = 15_000;

export async function readJson<T>(res: Response, schema: z.ZodMiniType<T>): Promise<T> {
  const raw: unknown = await res.json();
  return schema.parse(raw);
}
