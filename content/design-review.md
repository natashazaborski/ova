# Phase 08 design review

Design and motion pass, 29 December 2026. **Status: draft. Nothing is clinically approved, deployed or committed.**

| | Verdict |
| --- | --- |
| Simulated appointment | **Ready.** Both comparison journeys and the clinic reset passed |
| Patients | **Not ready.** See `content/review-queue.md` |

## What was wrong, and what changed

Ordered by how badly each could mislead or block someone.

| # | Where and when | What it did to the viewer | Now |
| --- | --- | --- | --- |
| 1 | Any animation, pressing Play | No sound existed, so it seemed broken | **With sound** and a **Sound** switch read each caption word for word, with a voice on the device |
| 2 | End of all 17 loops | The last and first drawings were laid over each other, showing anatomy that does not exist | The last picture rests, clears to an empty board, then the first appears |
| 3 | Combined pill and mini pill, first step | Hormones floated between organs | They stay inside the gut, a vein and the blood |
| 4 | "What about the ring?" as a first question | The answer jumped to a different step, and the picture scrolled away | It answers the delivery step on screen, and the picture stays beside it |
| 5 | **Back to comparison**, pressed quickly | The other method could stay on screen | It always returns to the method and step you left |
| 6 | Hormonal IUD, last step | The enlarged ovary covered the device | The device stays in view |
| 7 | Hormonal IUD, lining step | The thinning was hard to see | A dashed line shows where the lining was |
| 8 | Tubal surgery | Sperm crossed solid muscle, or piled up in one spot | The opening is drawn, and sperm are spread out |
| 9 | Emergency pills, last step | The timeline seemed to run backwards | The first case clears, and the second is labelled "A different example" |
| 10 | Clinic picture switch, after a tap | Two choices looked selected at once | One shared switch everywhere, with no colour left behind by touch |
| 11 | Clinic figure | Small for reading across a desk | About 40% wider on a 1440 or 1024 pixel wide screen |
| 12 | Phone comparison | Play was cut off by the bottom bar | The controls are in view |
| 13 | 3D models | A drag that ended where it began chose a part. The parts list covered the model | A drag never chooses. The list closes after a choice |
| 14 | Joined blood vessels, ring wall, cycle figure | Gaps, a hard cut edge, a clipped ovary | Joined, faded and fully in frame |

The implant's change of scene also clears before the next picture, and labels on the phone anatomy drawing no longer touch.

**Text I added:** three control labels (**With sound**, **Sound on**, **Sound off**), one message if the voice will not start, and the picture label "A different example". No caption or guide text changed.

## Sound, and its limits

- It is off until someone asks, because a phone that talks in a waiting room tells everyone what is on it.
- It uses only voices installed on the device. Nothing is sent anywhere. With no such voice, the control does not appear.
- With sound on, the story plays once instead of looping, and slows or waits so the picture and words stay together.
- If a voice does not start, it tries the others on the device, then says so.
- Clinic mode has no sound, on purpose.
- A page cannot tell when the computer itself is muted.

## Measurements

One Windows laptop with test browsers. **These are not results from a real phone or tablet.**

| Landing page, production build | Before | After |
| --- | --- | --- |
| Downloaded, phone / desktop | 409 KB / 402 KB | 410 KB / 403 KB |
| Main content shown, phone (4x slower processor) / desktop | 0.8 s / 0.6 s | 1.1 s / 0.6 s |
| Layout shift | 0 | 0 |
| 3D canvases, and work while idle | None | None |

The landing page's own code did not change. The slower phone time is one set of three runs, on a busier machine.

| Patch and ring animation, development build, measured back to back | Before | After |
| --- | --- | --- |
| Desktop | 37.5 frames a second at 496 px wide | 38.6 at 592 px wide |
| Phone, 4x slower processor | 4.8 | 4.9 |
| Desktop, frames slower than 50 ms, in 8 s | 10 | 8 |

Playback speed is unchanged. The laptop was on battery and busy, so compare the columns, not the numbers. When idle, the desktop size ran at 58 frames a second. The animations cannot be measured in a production build, because unreviewed drawings are left out of it. **A real, slower phone still needs testing.**

First comparison: four selections, counting the opening choice.

## Tests

| Check | Result |
| --- | --- |
| Lint, types | Pass |
| Unit tests | 273 pass |
| All 180 browser tests on the finished code, in two runs | 172 pass, 0 fail, 8 skipped because they apply to one screen size or to paper |
| Production build and leak scan | Pass: 361 draft phrases, 38 routes. Ask Ova, voice and sharing stay closed |
| Sharing with made-up approved guides | 4 of 4: scan, copy, print, withdraw |
| Scripted journeys, recorded | 15 of 15 checks pass |
| Sound in Chrome | Real output measured for about 4 seconds, until the computer was muted |
| Sound in Edge | The browser reported speaking. Output not measured, because the computer was muted |

**Mocked:** the microphone, transcription and voices in automated tests. Ask Ova ran on local search only. **Nothing was sent to Groq.**

**Not tested:** real phones, tablets, printers, cameras and clinic screens, Safari, Firefox, screen readers, and whether people understand the animations.

## Demo script, about four minutes

**Set up:** unmute the computer. Run `npm run dev` with `OVA_ASK_MODE=local` and `OVA_VOICE_MODE=mock` for a demo that sends nothing. Use made-up questions.

| Step | Do this | You should see |
| --- | --- | --- |
| 1 | Open http://localhost:3000. Choose **Find my options**, then **I want to compare my options.** | The method picker |
| 2 | Pick **Patch**, **Vaginal ring**, then **Compare these two** | Both methods side by side |
| 3 | Scroll to "Compare how they work". Choose **Delivery**, turn **Sound** on, press Play | Hormones cross the skin while the caption is read |
| 4 | Pause in the first step. Choose **Ask about this**, type "What about the ring?" | The ring at the same step, with the answer beside it |
| 5 | Choose **Back to comparison** | The patch, on Delivery |
| 6 | Open http://localhost:3000/compare?a=copper-iud&b=hormonal-iud. At "See the difference", choose **View in 3D** | The copper wire, labelled |
| 7 | Choose **Hormonal IUD**, **See where it sits**, then **Parts** and **Uterine lining** | Same angle, new device, no copper label, lining outlined |
| 8 | Open http://localhost:3000/clinical. Choose **Copper IUD and Hormonal IUD**, then Play | A larger picture, with no sound or Ask Ova |
| 9 | Choose **Take-home guide**, then **Try the handoff with a sample** | A nonmedical sample. Real guides stay locked |
| 10 | Choose **End session**, then press Back | A blank start. The visit does not return |

## Evidence

Screenshots and recordings show draft wording, so they are in `content/drafts/phase-08/`, which Git ignores and builds leave out. Keep them private.

- `contact-before.png` and `contact-after.png`: every loop, version and the cycle
- `compare-phone-*`, `compare-tablet-*`, `compare-desktop-*`: matched before and after views
- `1-patch-ring-followup.webm`, `2-iud-handoff.webm`, `3-clinic.webm`: silent recordings

## Changed files

- **Sound:** `src/lib/voice/speech.ts`, `src/lib/explainer/narration.ts`, `src/lib/client/sound.ts`, `src/components/explainer/use-narration.ts`
- **Playback:** `src/lib/explainer/{clock,steps}.ts`, `src/components/explainer/{explainer-figure,explainer-canvas,compare-explainer,cycle-explainer}.tsx`, `use-explainer.ts`
- **Drawings:** `src/components/explainer/kit.tsx`, `src/components/explainer/scenes/`
- **Shared switch:** `src/components/segmented.tsx`, used by the comparison, guides, anatomy, 3D and clinic
- **Ask Ova:** `src/components/ask/{ask-provider,ask-here,ask-composer}.tsx`, `src/lib/ask/commands.ts`
- **3D:** `src/components/viewer/{scene,model-viewer}.tsx`, `look.ts`
- **Layout:** `src/app/globals.css`, `src/components/{compare-experience,icons}.tsx`, `src/components/clinic/clinic-show.tsx`, `src/components/visual/{figure-panel,guide-figure}.tsx`, `src/lib/visual/geometry.ts`
- **Tests:** `tests/unit/{explainer,voice}.test.ts`, `tests/e2e/{explainer,ask,viewer}.spec.ts`

## Still open

1. Every clinical question in `content/review-queue.md`.
2. Playback on a real, slower phone, and the untested devices and browsers above.
3. With a screen reader running, Ova's voice and the reader's may talk over each other.
4. The device's built-in voice can sound robotic. A recorded human voice would need its own review.
