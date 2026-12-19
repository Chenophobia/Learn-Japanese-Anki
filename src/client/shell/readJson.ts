import type { z } from "zod/mini";

export async function readJson<T>(res: Response, schema: z.ZodMiniType<T>): Promise<T> {
  const raw: unknown = await res.json();
  return schema.parse(raw);
}
