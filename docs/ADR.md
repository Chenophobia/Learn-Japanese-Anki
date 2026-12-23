# Decision log

What each merged ticket did, newest first.

## LJA-34: Talk says when it is waiting for the microphone

Merged: 2026-12-23 · Short name: Microphone hint in Talk · Version: fix · Pull request: #27

When the browser still needs your permission for the microphone, Talk now says so instead of only showing "Connecting…".

- Talk asks you to allow the microphone after half a second without an answer, so people who already allowed it normally never see that line.
- Talk gives up after 60 seconds without an answer, says how to allow the microphone, and switches off a microphone that is allowed later.
- Each microphone problem has its own line with what to do, and an unknown cause says that the microphone did not start instead of calling it blocked.
