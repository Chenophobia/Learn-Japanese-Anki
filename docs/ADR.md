# Decision log

What each merged ticket did, newest first.

## LJA-34: Talk says when it is waiting for the microphone

Merged: 2026-12-23 · Short name: Microphone hint in Talk · Version: fix · Pull request: #27

When the browser still needs your permission for the microphone, Talk now says so instead of only showing "Connecting…".

- Talk asks you to allow the microphone after half a second without an answer, gives up after 60 seconds, and switches off a microphone that is allowed later.
- Each microphone problem has its own line with what to do, and an unknown cause says that the microphone did not start instead of calling it blocked.
- On small phones the cards have tighter spacing, so a meaning that needs two lines can be read whole without smaller text.

## LJA-33: A page that was left open moves to the new version by itself

Merged: 2026-12-23 · Short name: Open pages update themselves · Version: fix · Pull request: #28

A page you left open notices that a new version has gone live and loads it by itself, instead of showing "Loading…" for ever.

- A page left open loads a new version by itself when you come back to it or change page, but never during a call, a rating, a shown answer or a practice round.
- An open Practice page counts as a running round as soon as a card is dealt, so it updates when you leave it and not while you are on it.
- A page that cannot load says so and offers "Try again" instead of showing "Loading…" for ever.

## LJA-32: A slow network never holds up the start of a call

Merged: 2026-12-23 · Short name: Calls start without a long wait · Version: fix · Pull request: #24

A call in Talk starts within a couple of seconds of waiting, also when one of your network connections is slow to answer.

- It passed its review.

## LJA-31: The call in Talk works with the real voice service, not only with the stand-in

Merged: 2026-12-23 · Short name: Call meets the real service · Version: fix · Pull request: #23

Calls in Talk connect reliably, your partner stops when you talk over it, and running out of credit is said plainly.

- It passed its review, with minor notes.

## LJA-29: Talk is a live voice call with a Japanese partner

Merged: 2026-12-23 · Short name: Live call in Talk · Version: major · Pull request: #21

Talk is now a real voice call: press Call and speak, and your partner answers out loud in Japanese, with help in English when you get stuck.

- It passed its review, with minor notes.

## LJA-30: The operator guides act on the app that is really running

Merged: 2026-12-23 · Short name: Safe operator guides · Version: fix · Pull request: #22

Whoever follows a guide to add a user, reset a password, load a new curriculum or back up reaches the running app with the running version, never an older copy of the code.

- It passed its review, with minor notes.

## LJA-28: The Japanese app's repository holds only what is current and used, and nothing private

Merged: 2026-12-23 · Short name: Japanese app tidy-up · Version: fix · Pull request: #20

The Japanese app's repository holds only pages and files that are true and used today, and nothing private about its owner.

- It passed its review, with minor notes.

## LJA-27: Cards fit a phone held sideways, and the Talk and sign-in buttons are easy to tap

Merged: 2026-12-22 · Version: fix · Pull request: #18

On a phone held sideways the whole flashcard (word, reading, meaning, example) sits inside the card instead of spilling over the lines around it, and the last controls that are still a little small (Talk's text box, Hold to talk and Send, and Sign in) are comfortable to hit with a finger.

- It passed its review, with minor notes.

## LJA-26: Every control is easy to tap, and the top menu is evenly spaced

Merged: 2026-12-22 · Version: fix · Pull request: #16

On a phone or an iPad every button, toggle and checkbox outside the Talk composer is comfortable to hit with a finger, the top menu looks evenly spaced, and the Practice controls fit a small phone neatly.

- It passed its review, with minor notes.

## LJA-25: Talk works on iPhone and iPad

Merged: 2026-12-22 · Pull request: #15

On a phone or an iPad the Talk page works like a messaging app.

- It passed its review, with minor notes.

## LJA-24: Study and Practice buttons always in reach on phones and iPads

Merged: 2026-12-22 · Pull request: #14

On a phone or an iPad, in either orientation, the buttons under a card (Show answer, the four ratings, Next, Again soon, Check) are always on screen at the bottom where a thumb reaches them.

- It passed its review, with minor notes.

## LJA-23: Every page fits an iPhone and an iPad screen

Merged: 2026-12-21 · Pull request: #10

On any iPhone or iPad, in either orientation, every page fits the screen: the top menu shows all five pages and both buttons in full, and no page is wider than the screen, so nothing shrinks or slides sideways.

- It passed its review, with minor notes.

## LJA-22: Talk tab: a short review when the talk ends

Merged: 2026-12-21 · Pull request: #8

When the user ends a talk they get a short review in English of what to fix and which new words came up, so mistakes are not corrected mid-conversation but are not lost either.

- It passed its review, with minor notes.

## LJA-21: Talk tab: speak to the partner

Merged: 2026-12-21 · Pull request: #8

The user can hold a button, say a line in Japanese and have it sent to the partner as text, so a talk needs no typing.

- It passed its review, with minor notes.

## LJA-20: Talk tab: the partner speaks its replies

Merged: 2026-12-21 · Pull request: #8

The user hears each of the partner's replies in the VOICEVOX voice of the card recordings, starting while the rest of the reply is still being written.

- It passed its review, with minor notes.

## LJA-19: Talk tab: a typed conversation with an N4-level partner

Merged: 2026-12-21 · Pull request: #7

A signed-in user can open a Talk tab, pick a topic and have a typed Japanese conversation with a partner that keeps to JLPT N4 and prefers the words the user has already learned.

- It passed its review, with minor notes.

## LJA-18: Practice: sentence builder

Merged: 2026-12-20

In Practice the user can switch to Sentences: they see the English of a sentence from the topics they chose and rebuild the Japanese from word tiles, with a few tiles mixed in from their other chosen topics.

- It passed its review, with minor notes.

## LJA-17: Practice: listening mode

Merged: 2026-12-20

In Practice the user can switch to Listening: they hear a card's recording without seeing the Japanese, pick its meaning from four choices, and go on without end.

- It passed its review, with minor notes.

## LJA-15: Practice: weak spots

Merged: 2026-12-20

In Practice the user can narrow the chosen topics to the cards they miss most, and go over just those without end.

- It passed its review, with minor notes.

## LJA-16: Stats: best streak and accuracy trend

Merged: 2026-12-20

The Stats page shows the user how their streak and their accuracy are going over time, not only today's numbers.

- It passed its review.

## LJA-14: Practice: choose topics and mix them

Merged: 2026-12-20

On the Practice tab the user picks one or more course topics they have already studied, from any part of the course, and practises them mixed together in one endless round.

- It passed its review.

## LJA-9: Romaji under kanji and vocabulary readings

Merged: 2026-12-19

The turned card shows how a reading is spelled in Latin letters, for kanji and vocabulary as it already does for kana.

- It passed its review, with minor notes.

## LJA-8: Practice tab: go over learned cards again without end

Merged: 2026-12-19

A new Practice tab lets the user go over every card they have already learned, as many times as they like, without changing their study schedule.

- It passed its review.

## LJA-7: Make the card recordings with VOICEVOX

Merged: 2026-12-19

One command makes a recorded Japanese voice for every card, so the sound built in LJA-6 has something to play.

- It passed its review, with minor notes.

## LJA-6: Tap a card to see and hear how it is read

Merged: 2026-12-19

While studying, tapping the flashcard turns it over, shows how it is read and what it means, and plays a recorded Japanese voice.

- It passed its review, with minor notes.

## LJA-5: Stats page

Merged: 2026-12-19

The user can see how their study is going: streak, retention, counts, a year of activity and progress by chapter, as in the SvelteKit version.

- It passed its review.

## LJA-4: Study a card

Merged: 2026-12-19

A user can study their queue in the React version: see a card, flip it, rate it, and move to the next, with the same scheduling, keyboard use and safety as before.

- It passed its review, with minor notes.

## LJA-3: Course map

Merged: 2026-12-19

The home page shows where the user is in the whole curriculum and sends them to study, exactly as the SvelteKit version does.

- It passed its review, with minor notes.

## LJA-2: The app shell: header, theme and coming back to the tab

Merged: 2026-12-19

Every signed-in page has the same header, a theme toggle that never flashes the wrong theme, and data that refreshes when the user comes back to the tab.

- It passed its review, with minor notes.

## LJA-1: Sign in, sign out and the page guard

Merged: 2026-12-19

A user created by the operator can sign in, stay signed in, and sign out in the React version, and nobody reaches any other page without signing in.

- It passed its review, with minor notes.
