import { useState } from "react";
import { loginResponseSchema } from "../../shared/api.ts";
import { readJson } from "../shell/readJson.ts";

export function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const res = await fetch(`/api/login${window.location.search}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, password, remember }),
    });
    const data = await readJson(res, loginResponseSchema);
    if ("redirectTo" in data) {
      window.location.href = data.redirectTo;
      return;
    }
    setUsername(data.username ?? username);
    setError(data.error);
  }

  return (
    <div className="bg-paper flex min-h-screen items-center justify-center p-6">
      <form
        onSubmit={onSubmit}
        className="border-hairline bg-surface w-full max-w-sm space-y-4 rounded-2xl border p-6 shadow-sm sm:p-8"
      >
        <h1 className="text-ink text-2xl font-semibold">Sign in</h1>

        {error && (
          <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}

        <label className="block space-y-1">
          <span className="text-ink-muted text-sm font-medium">Username</span>
          <input
            name="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
            className="border-hairline bg-paper text-ink placeholder:text-ink-muted focus:border-accent focus:ring-accent w-full rounded-md border px-3 py-2 focus:ring-2 focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-ink-muted text-sm font-medium">Password</span>
          <input
            name="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            className="border-hairline bg-paper text-ink placeholder:text-ink-muted focus:border-accent focus:ring-accent w-full rounded-md border px-3 py-2 focus:ring-2 focus:outline-none"
          />
        </label>

        <label className="text-ink-muted flex min-h-11 items-center gap-2 text-sm">
          <input
            name="remember"
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="accent-accent rounded"
          />
          Keep me signed in on this device
        </label>

        <button
          type="submit"
          className="bg-ink text-paper focus-visible:ring-accent focus-visible:ring-offset-surface min-h-11 w-full rounded-md px-4 py-2 font-medium transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          Sign in
        </button>
      </form>
    </div>
  );
}
