# The Japanese app's repository holds only what is current and used, and nothing private

Short name: Japanese app tidy-up
In one sentence: The Japanese app's repository holds only pages and files that are true and used today, and nothing private about its owner.
Version: fix

## Goal
The owner asked on 2026-12-23 for a full tidy-up of the projects. This repository is public. After this ticket it holds no private detail of the owner's, no plans for the version the React app replaced, and settings files that match what the app reads. Nothing the app does or shows changes.

## Done-check (must be able to pass or fail)
1. No tracked file holds a home folder path with a real account's name. The saved gate output of 18 tickets under `docs/work/` does today, eight lines each. In those lines only the part up to and including the ticket's working folder is cut, so the rest of each record stays as it was.
2. The test run prints no stack trace for an error a test provokes on purpose. Today the tests that start the server without a built client print the same error with full paths, which is where item 1's lines come from. The tests still prove that the server reports the error.
3. The owner's first name stands in no tracked file, any case. The sign-in tests use it as a made-up user name; they get a neutral one.
4. `docs/archive/` is gone: plans, specs and notes for the version before 2026-12-19 and for the move to React. What is still true in them and stands nowhere else moves to the page that owns the subject; the report says what moved, or that nothing did. No page links to the folder. The report names the last commit that holds it and the command that brings it back.
5. `.env.example` lists every setting the server reads that an operator would set, apart from Talk's, each with one line of explanation, and no setting the app does not read. `SESSION_SECRET` is gone from it and from the configuration page. A live `.env` that still has the line keeps working.
6. `tickets/TEMPLATE.md` has the lines Achentic reads: `Short name:`, `In one sentence:`, `Version:`, `Preview:`, `Depends on:` and `Add to:`, each with a few words on what goes there, and its line about Known says that a ticket holds no name, host name, address, login or folder of the owner's.
7. The app is the same: every existing test passes, apart from the names in item 3 and the output in item 2, and the browser check passes unchanged.

## Proof wanted
- `npm run gates` output, green, with no path of the machine in it.
- `npm run docs` output, green.
- The browser check, green.
- For items 1 and 3, the number of matches before and after, without writing the words searched for.

## Known
- Found on 2026-12-23 by searching the tracked files. No password, key, token or e-mail address is in them; that was searched for too. The recordings are clean: 639 files, each used by a card, and every card has one. The unused-code check finds nothing.
- `CLAUDE.md` no longer refers to `docs/archive/`; that went in by a pull request of its own, because tickets may not touch that file.
- The pages under `docs/` and the front page belong to the documentation writer. Name in the build report what they have to say after this change: the sentence about the archive on the index page, and `SESSION_SECRET` on the configuration page and in the reasons page.
- The documentation check's own settings name `docs/archive/` as a folder to skip. That file is off limits and the line does no harm; leave it.
- `docs/work/` and `tickets/ready/` stay: they are the record of each ticket.
- Talk is about to be replaced as a whole by a ticket of its own. Leave its code, its settings and its pages alone here, except for items 1 to 3.
- Do not write the owner's name or the account's name into notes, report or tests. Say "the owner's name" and "the account's name".
- The git history stays as it is.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/LJA-28`. Do not push.
