# Decision log

What each merged ticket did, newest first.

## LJA-33: A page that was left open moves to the new version by itself

Merged: 2026-12-23 · Short name: Open pages update themselves · Version: fix · Pull request: #28

A page you left open notices that a new version has gone live and loads it by itself, instead of showing "Loading…" for ever.

- A page left open loads a new version by itself when you come back to it or change page, but never during a call, a rating, a shown answer or a practice round.
- An open Practice page counts as a running round as soon as a card is dealt, so it updates when you leave it and not while you are on it.
- A page that cannot load says so and offers "Try again" instead of showing "Loading…" for ever.
