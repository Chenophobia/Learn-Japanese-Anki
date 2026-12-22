import type { ReactNode } from "react";

export function BottomActionBar({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="action-bar"
      className="border-hairline bg-paper sticky bottom-0 z-10 mt-auto shrink-0 border-t -ml-[max(1rem,env(safe-area-inset-left))] -mr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] short:pt-2 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-ml-[max(1.5rem,env(safe-area-inset-left))] sm:-mr-[max(1.5rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]"
    >
      {children}
    </div>
  );
}
