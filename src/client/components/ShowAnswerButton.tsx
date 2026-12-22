export function ShowAnswerButton({ onReveal }: { onReveal: () => void }) {
  return (
    <button
      type="button"
      onClick={onReveal}
      className="bg-ink text-paper focus-visible:ring-accent focus-visible:ring-offset-paper short:py-2.5 w-full rounded-lg py-3.5 text-base font-medium transition-[opacity,transform] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97]"
    >
      Show answer
      <span className="ml-1.5 hidden text-sm opacity-70 sm:inline">(space)</span>
    </button>
  );
}
