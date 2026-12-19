import { useEffect, useRef, useState } from "react";
import { easeOutCubic, motionDuration } from "../../shared/motion.ts";

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function useTweenedNumber(value: number): number {
  const [shown, setShown] = useState(value);
  const current = useRef(value);

  useEffect(() => {
    const from = current.current;
    const to = value;
    const duration = motionDuration(500, prefersReducedMotion());
    if (duration === 0 || from === to) {
      current.current = to;
      setShown(to);
      return;
    }

    const start = performance.now();
    let frameId = requestAnimationFrame(function tick(now: number) {
      const t = Math.min(1, (now - start) / duration);
      const next = from + (to - from) * easeOutCubic(t);
      current.current = next;
      setShown(Math.round(next));
      if (t < 1) frameId = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frameId);
  }, [value]);

  return shown;
}

export function RollingNumber({ value }: { value: number }) {
  return <span className="tabular-nums">{useTweenedNumber(value)}</span>;
}
