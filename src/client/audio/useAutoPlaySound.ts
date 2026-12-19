import { useCallback, useState } from "react";
import { readAutoPlaySound, writeAutoPlaySound } from "./autoplay-preference.ts";

export function useAutoPlaySound(): [boolean, () => void] {
  const [autoPlaySound, setAutoPlaySound] = useState(() => readAutoPlaySound());

  const toggle = useCallback(() => {
    setAutoPlaySound((prev) => {
      const next = !prev;
      writeAutoPlaySound(next);
      return next;
    });
  }, []);

  return [autoPlaySound, toggle];
}
