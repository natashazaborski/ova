# Experience revision 09A

**Status:** ready for Natasha's review on a development computer. Not clinically approved, not recorded, not for patients. Phase 10 has not been started.

This file holds no draft wording. Screenshots, films and the full audit do, so they are in `content/drafts/`, which Git ignores.

## What was actually wrong

| Seen | Cause | Fix |
| --- | --- | --- |
| Large blank area above the player | Both a capture effect and a layout fault. The player was a sticky box in a column as tall as the page (5,308 px). A full-page capture taken after scrolling showed 3,514 px of empty column above it. Live, the same box also had its own scrollbar | One player, in one place beside the title. No sticky column, no inner scrolling |
| Play far down the page on phones | The player came after the whole overview, 1,284 px down on an 844 px screen | It follows the title and one sentence |
| Robotic voice | The browser's built-in speech, which here means Microsoft David or Zira | Removed from the player. Real recordings, or silence that says so |
| Signal leaving the mouth | The LH line started at the gland but was drawn over a face in profile, so it crossed the mouth | No head. The gland, vessel and ovary are placed from one set of points, and tests check the ends |
| "LH signal" nearly invisible, and moving while the words said less signal | The label and arrows were caught mid-fade, at odds with the caption | The simple film leaves LH out. The science film shows a labelled example without the method, then with it |
| Ask Ova giving odd answers | Groq **was** being used, and answered in about half a second. It can only choose passages, and none said what ovaries do. The same line came back for almost every question | A plain-English layer and word list to choose from. Definitions are settled without AI |
| Escape did nothing after tapping the suggestion, slow answers survived a change of pill type, a playing film could hold up the next page | Found by the new tests | Fixed |

## What changed

- **Home:** a playable example with a method picker. Words and film change together.
- **Guides, all 11:** name, one sentence, player, one upside, one downside, a specific comparison and a safety link in the first screen. The second row of links, repeated Ask links, "Show…" buttons and "Go deeper" are gone. One **See the science** switch opens the full guide's wording and, for five methods, a science film.
- **Films:** 22, timed to their words. Everything less used is under **More options**.
- **Words:** 63 terms open on a click, tap or Enter, and stop the film on that frame. **Show me** points at the part.
- **Comparisons:** one film with both methods throughout, for 45 pairs. Three have full scripts. Emergency contraception is never compared by numbers. "Pill" or "IUD" alone asks which one.
- **Ask Ova:** one header button, a compact box that avoids the picture, double-click on words and labels, one suggested question, one source, one next step.
- **Handouts and Clinic mode:** the plain summary comes first. The full wording follows.

**Moved:** the side-by-side 3D view of the two IUDs is now in Clinic mode only. Each IUD guide keeps its own 3D model.

## Measurements

| | Before | After |
| --- | --- | --- |
| Play button on the patch guide, phone (844 px tall) | 1,284 px down | 642 px |
| Film on the comparison page, desktop (768 px tall) | 1,036 px down | 209 px |
| Buttons and links on the patch page | 38 | 13 |
| Patch page length, desktop | 5,859 px | 4,442 px |
| Average reading grade, guides' first layer | 6.3 | 4.2 |
| Average reading grade, film captions | 4.5 | 3.6 |
| Patch film while playing, test browser | Not measured the same way | 50 to 54 frames a second |

Reading grade is a formula about word and sentence length. **It is not evidence that a 12-year-old understands.**

## Checks

| Check | Result |
| --- | --- |
| Lint, types, unit tests | Pass, 294 tests |
| Browser tests, desktop and phone | See the note below |
| Production build and leak check | Pass. 798 draft phrases, 42 routes, no audio, Ask Ova and voice closed |
| Release test with made-up approved guides | 4 of 4 |
| Audit | 177 passages for review, 59 lines to look at, 27 words with no guide source, 0 broken quotes |
| **Live Groq**, fictional questions | 6 of 6 sensible. Rate limits hit during testing fell back to Ova's own answers |

**Browser tests.** The full run of 196 had 176 pass, 10 skipped by design and 10 fail. The failures were three defects, since fixed, and tests that were too strict for a slow machine. All ten were then rerun and passed at both sizes. The full run was not repeated from the start.

**Mocked:** microphone, transcription, server faults, the AI outage message, and sound. The sound test uses a tone, not a voice. **Local:** all other Ask Ova tests. **Live:** only the row above.

## Not tested

Real phones, tablets, Safari, Firefox, screen readers, printers, real narration, real microphones, and whether any reader understands it.

## What is left

1. **Recordings.** None of the 67 exist. `content/narration.md` lists each file and how to add it.
2. **Clinical review.** `content/review-queue.md`, items A1 to A17 first.
3. **A plain version of the risks and "Who should check first".** Left in professional wording on purpose. Shortening safety text needs a clinician.

## A short comprehension check

Use made-up people and no personal questions. Show one guide to each reader, then close it and ask:

1. What is this method? Say it in your own words.
2. What is one thing someone might like about it?
3. What is one thing that could be hard?
4. What did the film show happening?
5. If someone using it had sudden chest pain, what should they do?

Try the patch, the copper IUD and one comparison with five or six readers. Write down their exact words. Where two or more get the same thing wrong, change the page, not the reader.
