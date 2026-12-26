# <short title>

Short name: <a few words, shown in mission control>
In one sentence: <what a user can do after this, or what must never happen again>
Change: <new, improved or fixed; the heading this ticket stands under in the release notes>
Preview: <the path to open on the running app to see it, if there is one>
Depends on: <the ticket id this needs done first, if any>
Add to: <the open ticket this is a follow-up to, while that ticket is still open>

## Goal
<one sentence: what a user can do after this, or what must never happen again>

## Done-check (must be able to pass or fail)
<observable behaviour on the running app>

## Proof wanted
- `npm run gates` output, green.
- <screenshot of X / output of Y from the verify skill>

## Known
<facts, links, earlier decisions. No file paths, no code, no theory of the cause. No name, host name, address, login or folder of the owner's.>

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
