import { redirectSchema } from "../../shared/api.ts";
import { readJson } from "./readJson.ts";
import { navigateOnClick } from "./router.ts";
import { ThemeToggle } from "./ThemeToggle.tsx";

const LINKS: ReadonlyArray<{ href: string; label: string }> = [
  { href: "/", label: "Map" },
  { href: "/study", label: "Study" },
  { href: "/practice", label: "Practice" },
  { href: "/stats", label: "Stats" },
  { href: "/talk", label: "Talk" },
];

async function signOut() {
  const res = await fetch("/logout", { method: "POST" });
  window.location.href = (await readJson(res, redirectSchema)).redirectTo;
}

export function Header({ path }: { path: string }) {
  return (
    <header className="border-hairline bg-surface sticky top-0 z-10 border-b">
      <nav
        className="mx-auto flex w-full max-w-3xl items-center gap-0.5 px-1.5 py-2 min-[360px]:gap-1 min-[360px]:px-2 sm:gap-2 sm:p-4"
        aria-label="Primary"
      >
        {LINKS.map((link) => {
          const isActive = path === link.href;
          return (
            <a
              key={link.href}
              href={link.href}
              onClick={(event) => navigateOnClick(event, link.href)}
              aria-current={isActive ? "page" : undefined}
              className={`hover:text-ink focus-visible:ring-accent relative rounded-md px-1 py-2 text-sm min-[360px]:px-2.5 transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none sm:px-3 dark:hover:bg-white/10 ${
                isActive ? "text-ink font-semibold" : "text-ink-muted font-medium"
              }`}
            >
              {link.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="bg-accent pointer-events-none absolute inset-x-1.5 bottom-0.5 h-0.5 rounded-full"
                />
              )}
            </a>
          );
        })}

        <div className="ml-auto flex items-center gap-0.5 min-[360px]:gap-1">
          <ThemeToggle />
          <button
            type="button"
            onClick={signOut}
            aria-label="Sign out"
            className="text-ink-muted hover:text-ink focus-visible:ring-accent grid h-9 min-w-9 shrink-0 place-items-center rounded-md text-sm whitespace-nowrap transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none min-[360px]:px-2.5 sm:px-3 dark:hover:bg-white/10"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="h-5 w-5 min-[360px]:hidden"
            >
              <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M15 8l4 4-4 4M19 12H10" />
            </svg>
            <span className="hidden min-[360px]:inline">Sign out</span>
          </button>
        </div>
      </nav>
    </header>
  );
}
