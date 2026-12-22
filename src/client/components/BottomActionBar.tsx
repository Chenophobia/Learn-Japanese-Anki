import type { ReactNode } from "react";

export function BottomActionBar({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="action-bar"
      className="border-hairline bg-paper sticky bottom-0 z-10 mt-auto -mx-4 shrink-0 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] [margin-bottom:calc(env(safe-area-inset-bottom)_-_1rem)] sm:-mx-6 sm:px-6"
    >
      {children}
    </div>
  );
}
