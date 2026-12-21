import type { JSX } from "react";

export type ModeOption<T extends string> = { value: T; label: string };

export function ModeSwitch<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly ModeOption<T>[];
  onChange: (value: T) => void;
}): JSX.Element {
  return (
    <div className="border-hairline inline-flex rounded-lg border p-0.5">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => {
              if (!active) onChange(option.value);
            }}
            className={`focus-visible:ring-accent inline-flex min-h-11 items-center justify-center rounded-md px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none ${
              active ? "bg-ink text-paper" : "text-ink-muted hover:text-ink"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
