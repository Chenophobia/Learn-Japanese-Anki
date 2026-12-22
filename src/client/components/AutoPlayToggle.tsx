function SpeakerGlyph({ on }: { on: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-4 w-4"
    >
      <path d="M5 9v6h4l5 5V4L9 9H5z" fill="currentColor" stroke="none" />
      {on ? (
        <path d="M16.5 8a4.5 4.5 0 0 1 0 8M19 5.5a8 8 0 0 1 0 13" />
      ) : (
        <path d="M16 9l5 5M21 9l-5 5" />
      )}
    </svg>
  );
}

export function AutoPlayToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={on ? "Automatic sound: on" : "Automatic sound: off"}
      className="text-ink-muted hover:text-ink focus-visible:ring-accent flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
    >
      <SpeakerGlyph on={on} />
    </button>
  );
}
