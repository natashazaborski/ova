# Animated explainer records

**Status of every animation: draft. Not clinically reviewed.** None is served in production, and the drawings are compiled out of production builds.

- **Drawings:** original vector scenes in `src/components/explainer/scenes/`. No third-party artwork, clips or footage.
- **Timings and steps:** `src/lib/explainer/registry.ts`. Step names are in the captions file.
- **Captions and descriptions:** `content/drafts/Ova-Explainer-Captions.json`. Git ignores that folder, so share the file with Keea directly and keep a copy.
- **Sources:** every step quotes a sentence in Keea's guide. The tests and the page fail if the sentence is not there.

Phase 08 changed several drawings. Open questions for the reviewer are in `content/review-queue.md`.

## Coverage

| Guide | Version | Scene ID | Seconds | Opens with | Mechanism shown |
| --- | --- | --- | --- | --- | --- |
| Combined pill | | `combined-route` | 14.4 | Pack and body | Gut, liver, blood, brain signal fades |
| Patch | | `patch-skin-route` | 14.4 | Patch on a skin block | Skin, small vessels, brain signal fades |
| Vaginal ring | | `ring-wall-route` | 14.8 | Side view with ring | Vaginal wall, blood, brain signal fades |
| Mini pill | Norethindrone | `mini-norethindrone` | 14.8 | Pack and body | Mucus thickens, two example cycles |
| Mini pill | Drospirenone | `mini-drospirenone` | 14.8 | Pack and body | Mucus thickens, egg stays |
| Shot | | `shot-depot` | 14.6 | Medicine in muscle | Slow release over months, brain signal fades |
| Implant | | `implant-arm` | 17.4 | Rod in the arm | Release into blood, brain signal, mucus |
| Hormonal IUD | | `iud-hormonal-local` | 16.6 | Device in the uterus | Local release, mucus, lining, ovulation may go on |
| Copper IUD | | `iud-copper-local` | 14.6 | Copper winding | Copper slows sperm, egg not reached |
| Condoms | External | `condom-external` | 13.8 | Rolled cover | Fluid held behind the barrier |
| Condoms | Internal | `condom-internal` | 13.8 | Pouch with two rings | Fluid held behind the barrier |
| Emergency | Levonorgestrel | `emergency-levonorgestrel` | 14.6 | Ovary and undated line of time | Release moves later, or does not |
| Emergency | Ulipristal | `emergency-ulipristal` | 14.6 | Ovary and undated line of time | Release moves later, or does not |
| Emergency | Copper IUD | `emergency-copper` | 14.4 | Sperm in the uterus | Copper slows sperm |
| Tubal surgery | Tubes blocked | `tubal-blocked` | 14 | Both tubes | Egg and sperm stop on each side |
| Tubal surgery | Tubes removed | `tubal-removed` | 14 | Both tubes | No route between them |
| Cycle | | `cycle-timeline` | 26 | Ovary beside uterus | Lining and follicle change together |

## Conflicts and gaps between the draft and the references

1. **Copper IUD and implantation.** The copper IUD and emergency guides say it may also stop a fertilized egg from implanting. The WHO pages checked describe effects on sperm and on fertilization only. The animation leaves implantation out. The guide text is unchanged.
2. **Ulipristal, final step.** "A pill cannot delay an egg that is already out" follows from how the pill works, but the guide does not say it in those words. Confirm or replace it.
3. **Shot, pill, patch and ring also thicken mucus and thin the lining.** Their animations show the main effect only. The implant shows ovulation and mucus.
4. **Norethindrone.** The CDC says these pills stop ovulation in about half of cycles. The picture shows two example cycles and gives no number, because the guide gives none.
5. **Luteal phase length.** The two cycle references give different ranges. No number of days appears in the animation.

## For the clinical reviewer

- Hormones, copper and signals are symbols. Their number, size and speed mean nothing.
- The brain, ovary and body are joined by one simplified vessel. Real circulation passes through the heart and lungs.
- Sperm are shown slowing in mucus and near copper. Check that this is fair and not absolute.
- The egg stays put after a method "holds it back" as one example. Check the wording "in this example" is enough.
- The lining sheds without blood, on purpose.
- In the emergency animations, check the order of pill, LH rise and egg release, and that the undated line does not suggest a time limit.
- In the tubal animations, check the position of the closed part.
- Check that the internal condom's position and the ring's position look right in the side views.
