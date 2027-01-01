import { useCallback, useEffect, useState } from "react";
import type { z } from "zod/mini";
import { pageShown } from "./numbers.ts";
import { ANSWER_LIMIT_MS, readJson } from "./readJson.ts";

type Loaded<T> = { data: T | null; failed: boolean; load: () => void };

async function fetchAuthed<T>(url: string, schema: z.ZodMiniType<T>): Promise<T | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(ANSWER_LIMIT_MS) });
  if (res.status === 401) {
    window.location.href = "/login";
    return null;
  }
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return readJson(res, schema);
}

export function useAuthedJson<T>(url: string, schema: z.ZodMiniType<T>): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    void fetchAuthed(url, schema).then(
      (loaded) => {
        if (loaded !== null) setData(loaded);
      },
      () => setFailed(true),
    );
  }, [url, schema]);

  useEffect(load, [load]);

  useEffect(() => {
    if (data !== null) pageShown();
  }, [data]);

  return { data, failed, load };
}
