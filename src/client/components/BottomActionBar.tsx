import type { ReactNode } from "react";

export function BottomActionBar({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="action-bar"
      className="border-hairline bg-paper sticky bottom-0 z-10 mt-auto w-screen shrink-0 border-t ml-[calc(50%_-_50vw)] mr-[calc(50%_-_50vw)] short:pt-2 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto max-w-3xl pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]">
        {children}
      </div>
    </div>
  );
}
