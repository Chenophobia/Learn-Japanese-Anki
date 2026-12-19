import type { ReactNode } from "react";

export function ReadingLine({ children, audio }: { children: ReactNode; audio: ReactNode }) {
  return (
    <div className="flex items-center justify-center gap-1">
      {children}
      {audio}
    </div>
  );
}
