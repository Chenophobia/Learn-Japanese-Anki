export function PlaySoundButton({
  onPlay,
  size = "sm",
}: {
  onPlay: () => void;
  size?: "sm" | "lg";
}) {
  const buttonSize = size === "lg" ? "h-20 w-20" : "h-11 w-11";
  const iconSize = size === "lg" ? "h-10 w-10" : "h-5 w-5";
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onPlay();
      }}
      aria-label="Play sound"
      className={`text-ink-muted hover:text-ink focus-visible:ring-accent flex ${buttonSize} shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none`}
    >
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={iconSize}>
        <path d="M5 9v6h4l5 5V4L9 9H5z" />
        <path d="M16.5 12a4.5 4.5 0 0 0-2.5-4.03v8.06A4.5 4.5 0 0 0 16.5 12z" />
      </svg>
    </button>
  );
}
