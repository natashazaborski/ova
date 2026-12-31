# Ask Ova: how it decides, and what still needs review

## From question to answer

1. **Care check** (`src/lib/ask/care.ts`). Runs in the browser and again on the server, with no model. Personal, time-sensitive and possibly urgent questions stop here and get care links. It reads past hurried spelling, and tells "I have", "I don't have" and "what if I had" apart.
2. **Permission.** If AI is available, Ova asks before the first question goes anywhere. **Use AI** or **No AI** both answer it. The menu changes it at any time, and closing the page forgets it.
3. **Figures** (`figures.ts`). Questions that are only about how well a method works are answered here, with no model: "as a percentage?", "with perfect use?", "is that my chance every time?". The numbers come from the same records as the pages. A late or missed dose is answered from that method's label, word for word, and never gets a percentage.
4. **Gather** (`openTurn` in `write.ts`). Every fact on the method being talked about, and the closest ones on bodies and other methods, up to 36.
5. **Write** (`groq.ts`). With AI on, Groq gets the question, the last few turns of this chat, what is on the page, and those facts. It answers in its own words, in short parts, and lists the facts behind each part. If only some of it can be answered, it says what is missing.
6. **Check** (`faultIn`). Nothing is shown until it passes. See below. If it fails, the model hears which rule it broke and gets one more try, with fewer and closer facts.
7. **Show** (`present`). The words, a **Source** button with the facts and the published pages behind them, and at most one still change to a picture. It does not push another question.

If AI is off, busy, slow or refused twice, Ova answers itself from the guides (`answer.ts`), then from its facts (`recall.ts`), and says "Looked up, not AI". A service that failed is never described as a guide that has no answer. To switch writing off everywhere, set `OVA_ASK_MODE=local`.

**What it remembers.** The page holds the last methods, kind of use, form of the number and fact IDs, and up to four earlier turns. Nothing is stored. Clearing the chat, or ending a clinic visit, wipes it.

**Finding facts.** `npm run test:ova` measures this on 43 made-up questions. A keyword index (BM25) put 65% of the needed facts in its top five, no better than plain word matching. Sending everything about the method found all of them, so that is what happens, and a semantic model was not added.

**This changed in Ova 10.** Before, the model could only pick passage IDs and never saw their words, so every answer was a quotation. Now it writes. That makes it a conversation, and it means new sentences that no person has read. The checks below lower that risk. They do not remove it.

## What a written answer may not do

| Rule | Refused |
| --- | --- |
| Source | No facts listed, an unknown fact, or a fact about a method nobody asked about |
| Evidence | A part that names a hormone, the brain or a number its own facts do not mention |
| Numbers | Any number that is not in the facts it listed, a pregnancy rate without "a year", 93% used for correct use, or a percentage the wrong way round |
| Claims | A medical word no fact mentions, sentences made mostly of words no fact holds, "most people say…" |
| Caution | A lost "usually" or "can". Ova puts back the usual ones itself, always toward softer |
| Certainty | "Always", "completely", "100%" and the like, unless a fact says it |
| Known mistakes | A short list of wrong joins, such as estrogen thickening mucus, or both IUDs treated as one |
| Advice | What to choose, take or stop. "You're safe." A day for ovulation. Taking a device out at home |
| Comparing | Naming a winner, or answering about only one of two |
| Form | Links, code, repeats, or too long |

The rules live in `src/lib/ask/write.ts`, and `tests/unit/write.test.ts` holds a bad answer for each. They look at words. They cannot tell that a smooth, on-topic sentence is subtly wrong, so **a clinician still has to read real answers**.

## Facts

`content/drafts/Ova-Facts.v1.json` holds 211 short statements. Each was written from a public page that was read, and names it. They are not copied from the guides, so they can go to Groq while the guides stay private. Where sources disagree, there is no fact, and Ova says it does not know. They are drafts, need the same clinical review as the guides, and appear in `npm run content:audit`.

## What goes to Groq

| | Sent |
| --- | --- |
| The question, up to four earlier questions in this chat, and Groq's own earlier answers | Yes |
| Ova's facts, the methods on the page, and a word somebody pointed at | Yes |
| Draft guides, captions, a sentence somebody selected, answers quoted from the guides | Never |
| A question that went to care, then or later | Never |

Groq is off in every production build, whatever the settings say (`groqSettings` in `groq.ts`). Setting `OVA_ASK_MODE=groq` on a development machine is how a developer confirms they may use it.

**Models.** `openai/gpt-oss-120b` writes, and `openai/gpt-oss-20b` steps in when it is busy. `GROQ_WRITE_MODEL` changes which goes first. `GROQ_MODEL` is no longer used. On the plan tested, each model allowed 100 requests a day and 8,000 tokens a minute, which is about three questions a minute. Past that, Ova answers itself.

## Voice

1. The microphone opens only after a tap, and closes before anything is sent. A clip stops at 30 seconds.
2. A silent, discarded or interrupted clip is never sent. Switching tabs throws away an unsent clip.
3. The words land in the same text box, unchanged, for checking. Nothing is asked or moved until the visitor presses the button.
4. From there it is an ordinary typed question, with the same care check first.

Sent to Groq: the clip, the language (English) and one fixed list of spellings that is the same for everyone. Not sent: the page, the method, earlier questions. Ova stores no recordings or transcripts. Groq says it does not keep inference inputs by default, but may keep them up to 30 days to investigate errors or abuse, unless Zero Data Retention is on.

**Read aloud** uses only voices installed on the device. If there are none, the button does not appear. Animations never use a device voice. They play a real recording or stay silent (`content/narration.md`).

## Opening it

- **Header button:** one on every page. On a wide screen the page moves over and the chat sits beside it. Otherwise it opens where it covers the picture least.
- **Double-click** a word, a label on a drawing or a hotspot: opens in context, keeps the selection, sends nothing. Controls and text boxes keep their own double click.
- **Select a phrase:** a visible "Ask about this" button, for touch and keyboard.
- **Single click, tap or Enter** on a dotted word opens its meaning instead, with an Ask Ova link inside.

## Picture commands

`commands.ts` reads commands in the browser, so they work typed, spoken, offline and without a model. Small still changes happen at once. Playing, moving the camera or changing the view needs a press on a button that names the exact action. Groq may suggest a command from a fixed list when the words are unfamiliar, and that always needs a yes. Each change can be undone, camera angle included.

## For clinical review

- **Care wording and patterns** in `care.ts` were written for this milestone, not by Keea. No reviewed urgent-care pathway exists, so people get 911, Health811 and Ontario's emergency page. This is not triage, and it will miss some phrasings.
- **"Emergency contraception is time-sensitive"** and **"Emergency contraception is for use after sex, not all year"** are Ova's own lines.
- **Which sentence answers "How does it work?"** for each method: `MAIN_STEP` in `actions.ts`.
- **Copper IUD:** **Source** repeats the guide's line that it "may also" stop implantation. The facts leave it out. See the conflict in `explainers.md`.
- **"Say it more simply"**, in the menu, asks Groq for a shorter answer, or shows a shorter plain line when Ova is answering itself.
- **Word cards** give a line about the method being read. Those lines were written for the 09A revision.
- **Voice:** a misheard word could change a medical meaning ("does" and "doesn’t"). The review step is the safeguard. Ova never corrects a transcript itself, and says when the service was unsure.
- **Medicines:** the guides do not mention antibiotics as a group. Ova says so and quotes the medicines paragraph.

## Known gaps in the library

- Only three sentences have an outside source checked against that exact sentence (`references.ts`): hormonal IUD, copper IUD and emergency pills. The guides' reading lists do not say which sentence each study supports.
- The full guides do not describe the cervix, vagina, ovaries or tubes. The word list now does, in unreviewed plain English. The IUD frame, stem and threads still have no description.
- The implant and shot guides and facts do not say whether placement hurts, so Ova says it does not know.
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
