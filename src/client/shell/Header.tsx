import { redirectSchema } from "../../shared/api.ts";
import { endActiveCall } from "../call/liveCall.ts";
import { readJson } from "./readJson.ts";
import { navigateOnClick } from "./router.ts";
import { applyTheme, readTheme, ThemeToggle } from "./ThemeToggle.tsx";

const LINKS: ReadonlyArray<{ href: string; label: string }> = [
  { href: "/", label: "Map" },
  { href: "/study", label: "Study" },
  { href: "/practice", label: "Practice" },
  { href: "/stats", label: "Stats" },
  { href: "/talk", label: "Talk" },
];

async function signOut() {
  await endActiveCall();
  const res = await fetch("/logout", { method: "POST" });
  window.location.href = (await readJson(res, redirectSchema)).redirectTo;
}

function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-5 w-5">
      <circle cx="12" cy="5" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="12" cy="19" r="1.75" />
    </svg>
  );
}

function SignOutIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-5 w-5 shrink-0"
    >
      <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M15 8l4 4-4 4M19 12H10" />
    </svg>
  );
}

function toggleThemeFromMenu() {
  applyTheme(readTheme() === "dark" ? "light" : "dark");
}

function MobileHeaderMenu() {
  return (
    <details className="relative sm:hidden">
      <summary
        aria-label="More options"
        className="text-ink-muted hover:text-ink focus-visible:ring-accent flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center rounded-md transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none [&::-webkit-details-marker]:hidden dark:hover:bg-white/10"
      >
        <MoreIcon />
      </summary>
      <div className="border-hairline bg-surface absolute top-full right-0 z-20 mt-1 w-44 overflow-hidden rounded-md border shadow-lg">
        <button
          type="button"
          onClick={toggleThemeFromMenu}
          className="text-ink-muted hover:text-ink flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm transition-colors hover:bg-black/5 dark:hover:bg-white/10"
        >
          Toggle theme
        </button>
        <button
          type="button"
          onClick={signOut}
          className="text-ink-muted hover:text-ink flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm transition-colors hover:bg-black/5 dark:hover:bg-white/10"
        >
          <SignOutIcon />
          Sign out
        </button>
      </div>
    </details>
  );
}

function DesktopHeaderControls() {
  return (
    <div className="hidden items-center sm:flex sm:gap-1">
      <ThemeToggle />
      <button
        type="button"
        onClick={signOut}
        aria-label="Sign out"
        className="text-ink-muted hover:text-ink focus-visible:ring-accent inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md px-3 text-sm whitespace-nowrap transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/10"
      >
        Sign out
      </button>
    </div>
  );
}

export function Header({ path }: { path: string }) {
  return (
    <header className="border-hairline bg-surface sticky top-0 z-10 border-b">
      <nav
        className="mx-auto flex w-full max-w-3xl items-center pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0px,env(safe-area-inset-right))] pb-2 pl-[max(0px,env(safe-area-inset-left))] sm:gap-2 sm:pt-[max(1rem,env(safe-area-inset-top))] sm:pr-[max(1rem,env(safe-area-inset-right))] sm:pb-4 sm:pl-[max(1rem,env(safe-area-inset-left))]"
        aria-label="Primary"
      >
        <div className="flex min-w-0 flex-1 items-center justify-between sm:contents">
          {LINKS.map((link) => {
            const isActive = path === link.href;
            return (
              <a
                key={link.href}
                href={link.href}
                onClick={(event) => navigateOnClick(event, link.href)}
                aria-current={isActive ? "page" : undefined}
                className={`hover:text-ink focus-visible:ring-accent relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-sm transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none sm:px-3 dark:hover:bg-white/10 ${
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
        </div>

        <div className="ml-auto flex items-center">
          <MobileHeaderMenu />
          <DesktopHeaderControls />
        </div>
      </nav>
    </header>
  );
}
