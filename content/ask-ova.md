# Ask Ova: how it decides, and what still needs review

## From question to answer

1. **Care check** (`src/lib/ask/care.ts`). Runs in the browser and again on the server, with no model. Personal, time-sensitive and possibly urgent questions stop here and get care links.
2. **Understand** (`answer.ts`, `topics.ts`). Works out the method, version and topic. A named method beats a selected one, and a selected one beats the page. If two are possible, it asks.
3. **Find** (`corpus.ts`). Picks up to eight passages from the plain-English layer, the full guides, the word list and the cycle text. The plain line for a topic is preferred, and the full guide sits behind "Where this comes from". Each has a stable ID, method, version, topics and section.
4. **Choose.** Local mode takes the best match. In Groq mode the model picks IDs from the same list. It cannot write text.
5. **Check** (`refusePlan`). Every ID, method, version, topic and action must belong together. Otherwise the local choice is used, and the page says so.
6. **Show** (`compose`). The server puts together the source's own sentences. The page moves one figure at most, and only a still change happens without a click.

## What goes to Groq

| | Sent |
| --- | --- |
| The question, method IDs, section names, topic descriptions | Yes |
| Draft guide wording, captions, selected text, earlier questions | Never |
| Approved guide wording | Only once a reviewed library exists |

Groq is off in every production build, whatever the settings say (`groqSettings` in `groq.ts`).

## Voice

1. The microphone opens only after a tap, and closes before anything is sent. A clip stops at 30 seconds.
2. A silent, discarded or interrupted clip is never sent. Switching tabs throws away an unsent clip.
3. The words land in the same text box, unchanged, for checking. Nothing is asked or moved until the visitor presses the button.
4. From there it is an ordinary typed question, with the same care check first.

Sent to Groq: the clip, the language (English) and one fixed list of spellings that is the same for everyone. Not sent: the page, the method, earlier questions. Ova stores no recordings or transcripts. Groq says it does not keep inference inputs by default, but may keep them up to 30 days to investigate errors or abuse, unless Zero Data Retention is on.

**Read aloud** uses only voices installed on the device. If there are none, the button does not appear. Animations never use a device voice. They play a real recording or stay silent (`content/narration.md`).

## Opening it

- **Header button:** one on every page. The box opens where it covers the picture least.
- **Double-click** a word, a label on a drawing or a hotspot: opens in context, keeps the selection, sends nothing. Controls and text boxes keep their own double click.
- **Select a phrase:** a visible "Ask about this" button, for touch and keyboard.
- **Single click, tap or Enter** on a dotted word opens its meaning instead, with an Ask Ova link inside.

## Picture commands

`commands.ts` reads commands in the browser, so they work typed, spoken, offline and without a model. Small still changes happen at once. Playing, moving the camera or changing the view needs a press on a button that names the exact action. Groq may suggest a command from a fixed list when the words are unfamiliar, and that always needs a yes. Each change can be undone, camera angle included.

## For clinical review

- **Care wording and patterns** in `care.ts` were written for this milestone, not by Keea. No reviewed urgent-care pathway exists, so people get 911, Health811 and Ontario's emergency page. This is not triage, and it will miss some phrasings.
- **"Emergency contraception is time-sensitive"** and **"Emergency contraception is for use after sex, not all year"** are Ova's own lines.
- **Which sentence answers "How does it work?"** for each method: `MAIN_STEP` in `actions.ts`.
- **Copper IUD:** "Go deeper" repeats the guide's line that it "may also" stop implantation. See the conflict in `explainers.md`.
- **"Say it more simply"** shows a shorter plain line, or says there is no simpler wording.
- **Word cards** give a line about the method being read. Those lines were written for the 09A revision.
- **Voice:** a misheard word could change a medical meaning ("does" and "doesn’t"). The review step is the safeguard. Ova never corrects a transcript itself, and says when the service was unsure.
- **Medicines:** the guides do not mention antibiotics as a group. Ova says so and quotes the medicines paragraph.

## Known gaps in the library

- Only three sentences have an outside source checked against that exact sentence (`references.ts`): hormonal IUD, copper IUD and emergency pills. The guides' reading lists do not say which sentence each study supports.
- The full guides do not describe the cervix, vagina, ovaries or tubes. The word list now does, in unreviewed plain English. The IUD frame, stem and threads still have no description.
- The implant and shot guides do not say whether placement hurts.
- The mini-pill guide does not describe how the pill is absorbed.

## Before any public pilot

| Open question | Owner |
| --- | --- |
| Clinical approval of the guides, captions, drawings and care wording | Clinician and Keea |
| Groq's terms for medical use and for the ages of likely users | Team, with legal advice |
| Zero Data Retention switched on in Groq's Data Controls, and US storage acceptable | Team |
| Ontario privacy requirements (such as PHIPA) for typed health questions | Privacy advice |
| Rate limits shared across servers. Today's limit is held in one process's memory | Engineering |
| Testing with screen readers, Safari, Firefox and real phones | Team |

## Open for Phase 07

- Agree with clinic staff whether voice belongs in a shared room, where others can hear the question and the answer.
- Test real microphones, accents and noisy rooms. Nothing here has measured accuracy on real speech.
- Decide who may turn voice on for a clinic, and how patients are told.
- Test with screen readers, where Ova’s voice and the reader’s may overlap.
- Review the pictures from new angles, such as the back of each device.
