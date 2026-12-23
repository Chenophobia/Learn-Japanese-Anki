export function PageStatus({ retry }: { retry: (() => void) | null }) {
  if (!retry) return <p className="text-ink-muted text-sm">Loading…</p>;
  return (
    <div
      role="alert"
      data-testid="load-failed"
      className="border-hairline bg-surface flex flex-col items-center gap-4 rounded-2xl border p-6 text-center"
    >
      <p className="text-ink">This page could not load.</p>
      <button
        type="button"
        data-testid="try-again"
        onClick={retry}
        className="bg-ink text-paper focus-visible:ring-accent focus-visible:ring-offset-paper min-h-12 rounded-lg px-6 text-base font-medium transition-[opacity,transform] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97]"
      >
        Try again
      </button>
    </div>
  );
}
