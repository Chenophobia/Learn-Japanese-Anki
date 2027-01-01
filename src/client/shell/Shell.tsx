import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { shouldRevalidate } from "../../shared/revalidate.ts";
import { activityFlags } from "./activity-flags.ts";
import { Header } from "./Header.tsx";
import { emitRevalidate } from "./revalidate-bus.ts";
import { useRevalidate } from "./useRevalidate.ts";

export function Shell({ path, children }: { path: string; children: ReactNode }) {
  const wasHidden = useRef(false);
  const [revalidateCount, setRevalidateCount] = useState(0);
  useRevalidate(useCallback(() => setRevalidateCount((count) => count + 1), []));

  useEffect(() => {
    function revalidate(restoredFromBfcache: boolean) {
      if (
        !shouldRevalidate({
          restoredFromBfcache,
          wasHidden: wasHidden.current,
          ratingInFlight: activityFlags.ratingInFlight,
          answerRevealed: activityFlags.answerRevealed,
        })
      ) {
        return;
      }
      wasHidden.current = false;
      emitRevalidate();
    }

    function onPageShow(event: PageTransitionEvent) {
      revalidate(event.persisted);
    }

    function onVisibility() {
      if (document.visibilityState === "hidden") {
        wasHidden.current = true;
        return;
      }
      revalidate(false);
    }

    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Header path={path} />
      <main
        key={path}
        className="mx-auto flex w-full max-w-3xl min-h-0 flex-1 flex-col overflow-y-auto pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] short:pt-1 sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] sm:pt-6"
      >
        {children}
      </main>
      <span data-testid="revalidate-count" className="sr-only">
        {revalidateCount}
      </span>
    </div>
  );
}
