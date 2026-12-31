# Clinical review queue

Questions only a qualified reviewer can settle. Nothing here has been answered or approved, and no release setting has changed.

**How to find an item.** "Step" is the step ID in `src/lib/explainer/registry.ts`. Open **More options** (three dots) on the player and pick the part. Times in the older sections are from before 09A, so use the step. Source passages are named by guide section, not quoted, because the drafts must not be published. **Read the transcript**, also under More options, shows the exact sentence.

## Start with the evidence packet

`content/drafts/review/Review-Summary.md` now lists the decisions that matter most, with sources and suggested wording (private, see `content/clinical-review.md`). It answers part of this queue: items 1 to 4 below have evidence attached there as E52, E126, E19 and E16. **None of it is approved.**

New since then:

| # | Where | Question |
| --- | --- | --- |
| B1 | `content/drafts/Ova-Facts.v1.json` | 210 short facts that Groq may reword for readers. Each names its source. Are they true, and is anything missing? |
| B2 | Answers written by Groq | Read the answers in `content/drafts/ova10/Ova-10-Report.md`. Each has boxes for plain, true, and whether the picture teaches it |
| B3 | `src/lib/ask/write.ts`, `WRONG` | A list of mistakes to refuse. What other wrong ideas do you hear in clinic? |
| B4 | `src/lib/ask/care.ts` | New: taking out an IUD or implant at home goes to care. "I feel fine" and "what if" do not raise the alarm. Is that right? |

Added in revision 10A:

| # | Where | Question |
| --- | --- | --- |
| C1 | `content/drafts/review/Effectiveness-Decisions.md` | 18 figures are now shown large on the first screen. Six have a published source that disagrees, such as 93% here and 91% on MyHealth Alberta for the patch. Which should Ova use in Canada? |
| C2 | Hormonal IUD | The draft says 0.1 to 0.4 in 100, as CDC does. The World Health Organization says 0.7. Which? |
| C3 | The words under "What does using it correctly mean?" | New for each method, from product labels. Are they right and complete? |
| C4 | `patch.late` in `content/drafts/Ova-Facts.v1.json` | New. The Evra label's rules for a patch changed late, answered word for word |
| C5 | `src/lib/ask/figures.ts` | The fixed sentences for figures, such as "It can't tell you the chance for one time." |
| C6 | The recordings | Computer-made. Nobody has listened to them all. Please check the drug names, and that the tone is kind |

## Answer these first

| # | Method | Source passage | Time, step or mesh | Question |
| --- | --- | --- | --- | --- |
| 1 | Hormonal IUD | "Who should check first", breast cancer line | Text only | It says "have or **may have**". The six other guides that mention it say "have or **had**". Is this a typo? |
| 2 | Copper IUD | "How it works" here and in the emergency guide, implantation | `copper-iud`, 10 to 14.6 s, `meet` | The guide says it may also stop implantation. The WHO pages checked describe effects on sperm and fertilization only. The animation leaves it out. Which is right? |
| 3 | Emergency, copper IUD | "How it works" | `emergency.copper`, 4.4 to 9.8 s, `sperm` | The caption says copper harms sperm. In this guide, the sentence it cites speaks only of fertilization. The copper IUD guide does support it. Add a sentence here, or change the caption? |
| 4 | Emergency, ulipristal | "How it works", delaying ovulation | `emergency.ulipristal`, 10 to 14.6 s, `limit` | "A pill cannot delay an egg that is already out" follows from how the pill works, but the guide does not say it. Confirm or replace. |

## Changed in the experience revision (09A)

**Phase 09's own audit was never run in this repository.** Only this queue existed. `npm run audit:content` now compares the plain-English layer with the full guides and writes a private report to `content/drafts/audit/plain-v1.md`: every changed passage beside its original, and the films, comparisons, handouts, answers and recordings that depend on it. It finds lines to look at. It cannot say a line is right.

**All plain-English wording needs renewed review.** The full guides, the first captions and the supplied plain-English draft are unchanged.

| # | Where | Time, step or field | Question |
| --- | --- | --- | --- |
| A1 | Pill, patch, ring, shot, implant films | `messenger`, `ovary` | **Corrected picture.** The dotted line that seemed to leave a mouth is gone, and so is the head. The pituitary gland sits in a labelled inset, touching a blood vessel that runs on to the ovary. One vessel stands in for the whole circulation. Is that fair? This replaces item 12 |
| A2 | The same five, science versions | `usual`, `quiet` | New. An example with an LH rise, then one with the method and only a little LH. The line has no numbers. Is the shape fair? Is "the gland still sends out some hormones" right for each method? |
| A3 | The same five | `outcome` | New. Sperm in a tube, and a dotted circle where an egg could have been. Clear, or too certain? |
| A4 | Pill, patch, ring science versions | `ovary` | Says estrogen lowers FSH, so the egg does not fully grow. From "How it works" |
| A5 | All five | `why` field, Ask Ova's answer to "Why doesn't the egg come out?" | New wording in three sentences. Check the qualifiers |
| A6 | Mini pill | `use` field | Late windows of 3 and 24 hours, moved into plain words. Check there is no risk of misreading |
| A7 | Shot | `use` field | Bone strength is one plain line that says to ask, "especially if you're a teen". The full warning stays under risks. Is the short line strong enough? |
| A8 | Implant | `summary` and film | "Works for years". Canada's approval is for 3 years, shown separately. Is "years" acceptable first? |
| A9 | Copper IUD | Word card for the uterine lining | Says copper can irritate the lining a little. The guide says "a mild local reaction" |
| A10 | Emergency | `use` field | Three time limits together: 5 days, 7 days, and the 3-day label. Check the order and wording |
| A11 | Comparison: pill and copper IUD | `periods` | Dashed drop for a usual period, with a smaller and a larger drop. The page says the size is not an amount. Is it still misleading? |
| A12 | Comparisons between any two methods except emergency | One line per method and topic | 40 lines, each with a named source passage. Emergency contraception is never compared this way |
| A13 | Combined pill and hormonal IUD comparison | `hormones` | One line was added to the supplied script, saying the IUD "mostly works inside your uterus" |
| A14 | Word list | 27 words the guides do not define | Written for this revision, such as egg, fertilization, follicle, stroke and lupus. Listed in the audit report |
| A15 | "How well does it work?" | All methods with a yearly figure | The figure is now also a sentence and, for whole numbers, 100 dots. "Fewer than 1 in 100" stands for figures under 1. The exact figure is under See the science |
| A16 | Emergency warning signs | Every guide | The same sentence, shown as a list. No word was dropped. Is a list right for this? |
| A17 | Risks and "Who should check first" | Every guide | **Left in the professional wording on purpose.** Hard words open a meaning. They need a plain version written with a clinician |

## New or changed in Phase 08

These drawings changed for clarity. The captions and guide text did not.

| # | Method | Source passage | Time or step | What changed, and what to check |
| --- | --- | --- | --- | --- |
| 5 | Combined pill | "What happens in your body", gut to liver | 2.4 to 5.2 s, `gut` | Hormones now travel inside a vein drawn from the gut to the liver, instead of floating between them. Check its position and that one vein is a fair simplification. |
| 6 | Mini pill, both types | "How it works" | 2 to 4.4 s, `gut` | The same vein appears here, though this guide does not describe the liver. Keep it, or simplify? |
| 7 | Hormonal IUD | "How it works", lining | 9.9 to 13 s, `lining` | A dashed line shows where the lining was before. The amount of thinning is illustrative. Is it misleading? |
| 8 | Tubal surgery, tubes blocked | "How it works" | 3.2 to 14 s, `stop` | The tube's opening is now drawn through the wall of the uterus. Check its width, angle and position. |
| 9 | Tubal surgery, tubes removed | "How it works" | 4.2 to 9.4 s, `stop` | Sperm now stop inside the uterus. The egg is shown beside the ovary, then fades. Is that fair? |
| 10 | Emergency, both pills | "How it works" | 10.1 to 14.6 s, `limit` | A picture label, "A different example", marks the second case. Is it clear this is another person or cycle, not the same one later? |

## Still open from earlier phases

| # | Method | Source passage | Time, step or mesh | Question |
| --- | --- | --- | --- | --- |
| 11 | Combined pill, patch, ring, shot | "How it works" | From the `brain` step | Mucus and lining effects are in the text but not the animation. Is showing the main effect only acceptable? |
| 12 | Combined pill, patch, ring, shot, implant | "How it works" | `brain` step | **Replaced in 09A. See A1.** |
| 13 | Combined pill, patch, ring, shot, implant | "Effect on your cycle" | `ovary` step | The egg stays put, with a dashed ring around it. Does this overstate certainty? Only the implant's caption says "in this example". |
| 14 | Mini pill, norethindrone | "How it works" | 9.8 to 14.8 s, `ovary` | Two example cycles are shown side by side with no number. Could someone read this as half? |
| 15 | Shot | "What happens in your body" | 1.4 to 5 s, `depot` | A three-part dial stands for months passing. Is three parts right for every product used here? |
| 16 | Implant | "How it works" | 13.2 to 17.4 s, `mucus` | Mucus and lining are described together, but only the mucus is enlarged. |
| 17 | Hormonal IUD, mini pill, implant | "How it works" | `mucus` steps | Sperm slow but do not all stop. Is that fair and not absolute? |
| 18 | Ring | "What happens in your body" | 0 to 3 s, `wall` | Is the ring in a fair position in the side view? It must not look like a barrier. |
| 19 | Internal condom | "How it works" | 0 to 4.4 s, `place` | Check the inner ring's position by the cervix. |
| 20 | Emergency, both pills | "How it works" | 0 to 10 s | Check the order of pill, LH rise and egg release, and that the undated line does not suggest a deadline. |
| 21 | Cycle | Cycle text, simple and in depth | 0.8 to 5.6 s, `period` | The lining sheds without blood, on purpose. Keep it? |
| 22 | Cycle | Cycle text | 17.4 to 26 s, `waiting` | The unfertilized egg fades in the uterus around 20 s. Should it fade earlier, in the tube? |
| 23 | Both IUDs, 3D | Model notes in `content/models.md` | Meshes `frame`, `stem`, `coil`, `reservoir`, `threads_placed` | Shape, size and placement are schematic. Check depth, tilt and thread length. |
| 24 | Anatomy, 3D | Model notes | Meshes `uterus_section`, `lining_usual`, `lining_thin`, `cervical_canal`, `vagina_section` | The cavity is widened to show the inside. Is the note about it enough? |
| 25 | All | None | Care messages in `src/lib/ask/care.ts` | Written by the developer, not a clinician. They are not triage. Review every message and trigger. |
