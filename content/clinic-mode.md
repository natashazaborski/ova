# Clinic mode

For a clinician showing Ova to someone on a shared tablet or screen.

| | Status |
| --- | --- |
| **Ready for a simulated appointment** | Yes, with made-up scenarios. Every screen says "Draft for demonstration" |
| **Ready for patient use** | **No.** See "Before a patient uses this" |

## Demo script, about three minutes

1. Open `/clinical`. Say: "This is a draft, and nothing here is stored."
2. Tap **Copper IUD and Hormonal IUD**.
3. Tap **Harmful to sperm**, then **Hormonal IUD** at the top. The picture and words move to the matching step.
4. Tap **3D model**, then **In context**, to show where the device sits.
5. Tap **Compare** and read one row together.
6. Tap **Take-home guide**. Look over the preview. Point out that sharing is locked, and why.
7. Tap **Try the handoff with a sample**, then **Show QR code**. The sample address leads nowhere, on purpose.
8. Tap **End session**, and hand the tablet to the next person.
9. Tap **Patch and Vaginal ring** to repeat it without 3D.

## What ending a session clears

It clears the methods, view, animation, camera angles, highlights, search box, QR code, print preview, late replies, Ask Ova chat, saved visit questions and the microphone notice. It also ends visits in other Ova tabs in the same browser. Leaving the page, reloading or going Back ends the visit too.

A quiet visit warns after 4 minutes 15 seconds and ends at 5 minutes. Set `OVA_CLINIC_IDLE_MINUTES` (1 to 60) and rebuild to change that. The warning needs **Keep presenting**. Touching elsewhere does not count.

## What it cannot do

- Take back a link that was copied, scanned or photographed.
- Clear the device's clipboard. Copy something harmless afterwards if it matters.
- Delete a saved PDF, or a page left on a printer.
- Hide that `/clinical` was opened. Browser history shows "Clinic mode", with no method named.
- Clear history from the patient pages. A comparison made there names both methods in its address, so use Clinic mode on shared devices.
- Stop someone looking at the screen during the visit, or taking a screenshot.

## How a guide becomes shareable

All of these must be true. The server checks again each time a guide is opened, copied, shown or printed.

1. `content/reviewed/library.json` holds guides approved by a named, licensed clinician.
2. `content/reviewed/take-home.json` lists the guide as `published`, with who approved it, when, and an end date. Pictures and sources are approved separately. Its shape is in `src/lib/handoff/release.ts`.
3. That file holds the SHA-256 of the exact `library.json`. Changing one word locks everything until it is approved again.
4. `OVA_PUBLIC_ORIGIN` is a public https address, and Clinic mode is running at it.

To withdraw a guide, change its status to `withdrawn` in the running site's copy of the file. Old links then show "This guide isn't available". On hosting that packages files at build time, redeploy to do this, and confirm both files are included.

## Pilot scorecard

Fill this in on paper or in your own notes. Ova does not collect it. Do not write names, dates of birth, chart numbers or anything else about a patient.

| Measure | How to record it | Session 1 | Session 2 | Session 3 |
| --- | --- | --- | --- | --- |
| Time to the first useful comparison | Seconds from opening `/clinical` | | | |
| Help the clinician needed | None, one hint, or more | | | |
| Viewer can explain one difference in their own words | Yes, partly or no | | | |
| Handoff worked | Yes or no, and by QR, link or print | | | |
| Session reset worked | Next person saw a blank start: yes or no | | | |
| Would use Ova again | Clinician: yes, maybe or no. Viewer: yes, maybe or no | | | |

## Before a patient uses this

| Blocker | Who decides |
| --- | --- |
| Clinical approval of guides, captions, drawings, 3D models and safety wording | Licensed clinician and Keea |
| The copper IUD and emergency wording on implantation (see `explainers.md`) | Licensed clinician and Keea |
| Rights to every picture, font and model | Team |
| Privacy review, including PHIPA and use on shared devices | Privacy advice |
| Security review and hosting | Engineering |
| Testing on the clinic's own tablets, printers and phone cameras, and with a screen reader | Team and clinic |
| Consent and ethics for any pilot with real patients | Clinic |
