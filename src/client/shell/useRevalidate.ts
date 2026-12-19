import { useEffect } from "react";
import { onRevalidate } from "./revalidate-bus.ts";

export function useRevalidate(onFire: () => void): void {
  useEffect(() => onRevalidate(onFire), [onFire]);
}
