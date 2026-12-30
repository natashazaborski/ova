# Animated explainer records

**Status of every animation: draft. Not clinically reviewed.** None is served in production, and the drawings are compiled out of production builds.

- **Drawings:** original vector scenes in `src/components/explainer/scenes/`. No third-party artwork, clips or footage.
- **Steps:** `src/lib/explainer/registry.ts` holds each step's place in the drawing's own time. The words set the pace: `fitToWords` gives each step time to be read, or uses a recording's cues.
- **Captions, titles and descriptions:** `content/drafts/Ova-Plain-English.v1.json`. Each caption is also the narration script, word for word. The first captions file is kept, unchanged, as the original record.
- **Sources:** every step quotes a sentence in Keea's guide. The tests and the page fail if the sentence is not there.
- **Sound:** none recorded yet. See `content/narration.md`.

Open questions for the reviewer are in `content/review-queue.md`.

## Coverage

| Guide | Version | Scene ID | Parts | Story |
| --- | --- | --- | --- | --- |
| Pill, patch, ring, shot, implant | Simple | `combined-route`, `patch-skin-route`, `ring-wall-route`, `shot-depot`, `implant-arm` | 4 | Way in, past the pituitary gland in the blood, egg stays, no egg to meet |
| The same five | Science | `science-*` | 4 | An example LH rise, then only a little LH, egg stays, thicker fluid |
| Mini pill | Norethindrone, drospirenone | `mini-norethindrone`, `mini-drospirenone` | 3 | Fluid thickens. Two example cycles, or egg stays |
| Hormonal IUD | | `iud-hormonal-local` | 4 | Local release, fluid, lining, ovulation may go on |
| Copper IUD | | `iud-copper-local` | 3 | Copper slows sperm, egg not reached |
| Condoms | External, internal | `condom-external`, `condom-internal` | 3 | Fluid held behind the barrier |
| Emergency | Plan B type pill, ulipristal, copper IUD | `emergency-*` | 3 | Release moves later, or does not. Copper slows sperm |
| Tubal surgery | Blocked, removed | `tubal-*` | 3 | No route between egg and sperm |
| Cycle | | `cycle-timeline` | 4 | Lining and follicle change together |
| Comparison | Any two except emergency | `compare` | 4 or 5 | Both methods on one stage: routine, getting started, periods, hormones, a closing question |

Simple versions run 21 to 33 seconds, science versions 39 to 46, comparisons 31 to 52.

## How the gland and ovary picture is built

Every point comes from `AXIS` in `kit.tsx`: the inset, the gland and the ovary. The vessel and the LH route are drawn from those points, and a unit test checks that LH starts inside the gland, stays inside the vessel and ends at the ovary. Method hormones are teal dots. LH is an orange triangle. The simple version leaves LH out.

## Conflicts and gaps between the draft and the references

1. **Copper IUD and implantation.** The copper IUD and emergency guides say it may also stop a fertilized egg from implanting. The WHO pages checked describe effects on sperm and on fertilization only. The animation leaves implantation out. The guide text is unchanged.
2. **Ulipristal, final step.** "A pill cannot delay an egg that is already out" follows from how the pill works, but the guide does not say it in those words. Confirm or replace it.
3. **Pill, patch, ring, shot and implant also thicken mucus and thin the lining.** Their science versions show this. The simple versions show the main effect only.
4. **Norethindrone.** The CDC says these pills stop ovulation in about half of cycles. The picture shows two example cycles and gives no number, because the guide gives none.
5. **Luteal phase length.** The two cycle references give different ranges. No number of days appears in the animation.

## For the clinical reviewer

- Hormones, copper and signals are symbols. Their number, size and speed mean nothing.
- The gland, ovary and body are joined by one simplified vessel. Real circulation passes through the heart and lungs.
- Sperm are shown slowing in mucus and near copper. Check that this is fair and not absolute.
- The egg stays put after a method "holds it back" as one example. Check the wording "in this example" is enough.
- The lining sheds without blood, on purpose.
- In the emergency animations, check the order of pill, LH rise and egg release, and that the undated line does not suggest a time limit.
- In the tubal animations, check the position of the closed part.
- Check that the internal condom's position and the ring's position look right in the side views.
