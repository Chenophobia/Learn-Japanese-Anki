# Changelog

## Unreleased

### Fixed

- Talk now asks you to allow the microphone instead of waiting on "Connecting…", and gives up after 60 seconds without an answer. A missing microphone, one another program is using, one that does not start and a browser that offers none each show their own line with what to do. On a 320px-wide phone, a card meaning that wraps to two lines now stays inside the card. (LJA-34)
- A page you left open now loads a new version by itself when you come back to it or change page. It waits for a call, a rating, a shown Study answer or a Practice round. A page opened before this release needs one last reload by hand. Map, Study, Practice and Stats now offer Try again when they cannot load, instead of showing Loading for ever. (LJA-33)
- One slow network connection, such as a VPN, no longer holds up a Talk call or makes it fail. After 2 seconds the call goes ahead with the network addresses found so far. (LJA-32)
- A Talk call now sends the voice service your network addresses, so that it can connect. Your partner is told to stop when you talk over it. A reached spend or usage limit shows the no-credit line, and a call the service stops says so. (LJA-31)

### Changed

- Talk is now a live voice call: press Call and speak, and your partner answers out loud in Japanese. The typed chat and review are gone. (LJA-29)
- On a phone held sideways, the flashcard on Study and Practice now fits fully inside its border instead of spilling onto the lines around it, and a long example sentence scrolls inside the card instead of being cut off. Talk's text box and Sign in's button and "Keep me signed in" row are now comfortable to tap at every screen size. (LJA-27)
- On a phone or iPad, every button, toggle and checkbox outside the Talk tab is now comfortable to tap, the five page names in the top menu are evenly spaced, and below 640px wide the theme toggle and sign out share one "More options" menu so everything still fits. (LJA-26)
- On an iPhone or iPad, in either orientation, Talk now works like a messaging app. The conversation fills the screen and scrolls itself to the newest line, and the text box, the microphone button and Send stay pinned to the bottom edge. Holding the microphone while a thumb drifts no longer stops recording, typing no longer zooms the page, and End and review and New talk now fit a narrow screen. (LJA-25)
- On a phone or an iPad, in either orientation, the Show answer, rating, Next and Check buttons under a card now stay fully on screen and reachable at the bottom, never hidden behind the card or floating above empty space: the card grows to fill the room above them on a tall screen and shrinks, text included, to fit on a short one. (LJA-24)
- On an iPhone or iPad, in either orientation, every page now fits the screen. Sign out no longer runs off a narrow phone, every menu item has a 44px touch target, and the menu stays clear of the notch and home indicator. (LJA-23)
- A Talk tab conversation can be ended for a short English review once you've sent at least two lines: up to three corrections, each showing what you wrote, the corrected Japanese and why; up to five new words the partner used that you haven't learned yet; and one encouraging line. With nothing to correct, the review says so. New talk clears the review along with the conversation. (LJA-22)
- Talk's text box has a microphone button beside it when voice is set up: hold it with a mouse, a touch or the Space key to record a line in Japanese, and let go to send it, exactly like typing. The button shows it is live and counts the seconds. A clip under 0.4 seconds is dropped, recording stops by itself at 30 seconds, and a clip that comes back as empty text shows "I didn't catch that". Refusing microphone permission, or having no microphone, shows a one-line note and leaves typing untouched. Pressing it stops any speech that is playing. (LJA-21)
- Talk speaks each partner reply sentence by sentence, in the VOICEVOX voice of the card recordings, as the reply streams in. A sound on/off button, a speaker button on every partner line, and a voice credit appear only when the server has a VOICEVOX engine configured. Without one, Talk works as it did before. (LJA-20)
- A Talk tab after Stats offers a typed conversation with an N4-level partner: pick one of six starters, and the reply streams in as it's written. Stop ends a reply early, New talk starts over, and the partner sticks to simple です/ます Japanese using words and grammar you've already learned. (LJA-19)

- Practice's mode switch gains Sentences (`?mode=sentences`, kept in the address like Listening's `?mode=listen`): see the English of a sentence from your chosen topics, rebuild it from word tiles mixed with up to two tiles from your other sentences in play, tap a tile or use the keyboard, then Check reveals the right order along with the sentence's romaji, its source card and a play button when it has a recording. A running score is kept and a wrong answer comes back 4-6 sentences later. (LJA-18)
- Practice has a topic picker instead of a Kana/Kanji/Vocab/Grammar filter: pick any combination of already-learned topics, from any chapter, and practise them mixed in one round. An old `?kind=` address still works. (LJA-14)
- Practice has a Weak spots switch, off by default: narrow the round to the cards you miss most, up to 20 from the chosen topics, showing how often and when each was last missed. (LJA-15)
- Practice has a Cards/Listening mode switch, kept in the address as `?mode=listen` and surviving a reload: Listening shows how many cards can be heard, plays a card's recording, hides its Japanese, and asks you to pick its meaning from four choices, with keys 1-4 to answer, R to replay and Space or Enter to continue. (LJA-17)
- Stats shows a Best streak next to Day streak, and a 30-day Accuracy trend with a 7-day comparison. (LJA-16)
- The documentation follows one fixed structure, checked by `npm run docs`.
- The app runs on Node 24 (was 22), with ts-fsrs 6 on the same FSRS-6 scheduling model, so stored cards and their memory values are unchanged.

## 2026-12-19

### Added

- The React version of the app: sign-in, the chapter map, study, practice, statistics, card audio and a dark theme.
