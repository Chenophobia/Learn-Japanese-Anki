export function WeakSpotsToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <label className="text-ink-muted flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" checked={on} onChange={onToggle} className="accent-accent rounded" />
      Weak spots
    </label>
  );
}
