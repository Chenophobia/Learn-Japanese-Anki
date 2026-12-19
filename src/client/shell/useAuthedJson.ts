import { useCallback, useEffect, useState } from "react";
import type { z } from "zod/mini";
import { readJson } from "./readJson.ts";
import { useRevalidate } from "./useRevalidate.ts";

export function useAuthedJson<T>(url: string, schema: z.ZodMiniType<T>): T | null {
  const [data, setData] = useState<T | null>(null);

  const load = useCallback(() => {
    void fetch(url).then((res) => {
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      void readJson(res, schema).then(setData);
    });
  }, [url, schema]);

  useEffect(load, [load]);
  useRevalidate(load);

  return data;
}
