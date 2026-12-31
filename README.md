# Ova

Interactive birth control education for patients and clinicians.

**Status:** private clinician-review build, revision 10A. All educational content is an unreviewed draft and is visible only in local development.

## Run it locally

You need Node.js 24.15 or later in the 24 line.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. No API keys or outside services are needed.

Ask Ova answers from its own library by default. To let Groq hold the conversation (visitors are asked first), copy `.env.example` to `.env.local`, set `OVA_ASK_MODE=groq` and `GROQ_API_KEY`, and restart. `npm run dev` also reads a file that Windows saved as UTF-16, which Next alone would ignore.

To see the guides, place the draft at `content/drafts/Ova-Content-Draft.json`. Git ignores that folder. Without the file, the site runs and shows its "not published yet" pages.

### Voice

Voice is separate from text and off by default. Set `OVA_VOICE_MODE` in `.env.local`, then restart:

| Mode | What happens |
| --- | --- |
| `off` | Typing, picture commands and Read aloud work. There is no microphone button |
| `mock` | Practice mode. Sample phrases, no microphone, nothing sent |
| `groq` | Recordings go to Groq to become text, using `GROQ_API_KEY`. Use made-up questions only |

A production build ignores these settings and keeps voice off. See `content/ask-ova.md`.

### Clinic mode

Open <http://localhost:3000/clinical>. It keeps a visit in memory only, uses no AI, microphone or speech, and clears itself with **End session** or after 5 quiet minutes. `content/clinic-mode.md` has the demo script, what reset can and cannot do, how a guide gets approved for sharing, and the pilot scorecard.

QR codes, copying and printing stay locked until a guide is approved and `OVA_PUBLIC_ORIGIN` is set. In local development, "Try the handoff with a sample" shows them with nonmedical content.

## Checks

| Command | What it checks |
| --- | --- |
| `npm run lint` | Code style and common mistakes |
| `npm run typecheck` | Types, including routes |
| `npm test` | Content validation, comparison rules, search and selection logic |
| `npm run test:ova` | The 60 reliability cases with no key, network or cost |
| `npm run test:ova:live` | Optional. The same made-up questions through Groq, with your key. Uses up to about 100 requests. `OVA_ONLY=OVA10-012,X03` runs a few |
| `npm run test:ova:report` | Joins the runs into a private report, `content/drafts/ova10/Ova-10-Report.md` |
| `npm run content:audit` | Clinical review: what changed, what rests on it, and the reviewer packet. See `content/clinical-review.md` |
| `npm run content:frames` | Redraws the pictures in the reviewer packet |
| `npm run test:voice` | Optional. Makes one short computer-spoken clip and sends it to Groq. Uses no microphone. Only this and `test:ova:live` call Groq |
| `npm run build` | Production build |
| `npm run check:production` | Run after a build. No draft wording in the build output or in any response |
| `npm run audit:content` | Compares the plain-English layer with the full guides. Prints counts, and writes a private report to `content/drafts/audit/` |
| `npm run generate:audio` | Makes the narration on this computer. `-- --method=patch` does one method. See `content/narration.md` |
| `npm run check:audio` | Checks every recording, and listens to it with a local model |
| `npm run narration:sheet` | Writes a private sheet to follow while listening |
| `npm run content:numbers` | Lists every effectiveness figure, its source, and who disagrees, for the reviewer |
| `npm run models` | Rebuild the 3D models, checking that each device fits the cavity |
| `npm run test:release` | Builds the site with made-up approved guides, shares one, then withdraws it. Takes about 30 seconds and cleans up after itself |
| `npm run test:e2e` | Browser journeys on desktop and phone. Run `npx playwright install chromium` once first |

## Where things live

| Path | Contents |
| --- | --- |
| `content/drafts/` | Keea's draft. Never committed, never edited by code |
| `content/reviewed/` | The approved release, once one exists |
| `src/lib/content/` | Validation, the content loader, selectors, comparison rules, search |
| `src/components/` | Screens' building blocks |
| `src/components/art/` | Original SVG illustrations: methods, devices and the uterine cutaway |
| `src/components/visual/` | The interactive stage, its hotspots, and the guide text linked to it |
| `src/lib/visual/` | Scene registry and visual state, shared by 2D and 3D. No rendering |
| `src/lib/viewer/` | 3D scene manifest, action vocabulary and label layout. No Three.js |
| `src/components/viewer/` | The 3D viewer. Three.js is loaded only when someone opens it |
| `src/lib/explainer/` | Animation registry, the clock, typed actions and caption checks |
| `src/components/explainer/` | The player and the animated scenes |
| `content/explainers.md` | Animation coverage, conflicts and clinical review notes |
| `src/lib/ask/` | Ask Ova: care check, facts, writing and checking answers, passages, topics, actions, Groq adapter |
| `src/components/ask/` | Ask Ova in the page: panel, selection button, highlighting |
| `src/app/api/ask/` | The one server route Ask Ova uses |
| `src/lib/voice/` | Voice: the recorder, clip checks, transcription, reading aloud |
| `src/lib/ask/commands.ts` | Picture commands such as "zoom in on that", read without a server |
| `src/app/api/transcribe/` | Turns one clip into text. Local development only |
| `src/components/clinic/`, `src/app/clinical/` | Clinic mode |
| `src/lib/handoff/`, `src/app/take-home/` | Take-home guides and the rules for sharing them |
| `content/clinic-mode.md` | Demo script, limits, approval steps and pilot scorecard |
| `src/lib/content/effectiveness.ts` | The one place every effectiveness figure comes from |
| `scripts/audio/` | The narration generator and checker. Never part of the site |
| `content/revision-10a.md` | This revision: causes, changes, checks and what is left |
| `content/revision-09a.md` | The experience revision: causes, changes, checks and what is left |
| `content/design-review.md` | Phase 08: what changed, measurements, tests and demo script |
| `content/review-queue.md` | Open clinical questions |
| `content/narration.md` | How the recordings are made, checked and approved |
| `src/lib/content/plain.ts`, `pairs.ts`, `terms.ts` | The plain-English layer, comparison stories and word matching |
| `src/components/terms/` | Dotted words and their cards |
| `src/components/compare/` | The comparison page |
| `content/clinical-review.md` | How evidence and approval are recorded, and how to take something back |
| `content/ask-reliability.md` | What the 60 cases showed, and what is still untested |
| `content/ask-ova.md` | How Ask Ova decides, review items and release blockers |
| `scripts/models/` | Generator for the 3D teaching models |
| `content/models.md` | Model provenance and clinical review notes |
| `src/fonts/` | Local fonts with their licences (SIL OFL) |
| `tests/` | Unit and browser tests |

## How unreviewed content stays private

1. `src/lib/content/library.ts` is the only file that reads content. It is server-only, and it reads the draft only when `NODE_ENV` is `development`.
2. Production reads `content/reviewed/library.json`. If that file exists but the library or any method is not approved, with a reviewer and a date, the build fails.
3. `npm run check:production` searches the build output and live responses for phrases from the draft.
4. Draft screens carry a "Draft for clinical review" label.
5. The plain-English layer, narration scripts and recordings follow the same rules. Production answers 404 for draft audio.

The dev server shows drafts to anyone who can reach it. Do not expose it to the internet.

Every guide, card, comparison and search result comes from the same records. The professional guides are shown as written. The first layer is a separate plain-English draft that never edits them. To change medical text, change those files with Keea, not the code.

## How the illustrations respond

Every control sends one action to `visualReducer` in `src/lib/visual/state.ts`: text buttons, hotspots, labels, topics and the method switch. The state holds a method, scene, view, target and section. Anything without a drawing falls back to the still picture and the text.

`src/lib/visual/registry.ts` lists the parts each method can show and how to find the guide sentence that supports each one. Tests fail if a part has no matching sentence in the draft.

Before and after screenshots contain draft wording, so do not commit them.

## The 3D viewer

The 3D view is offered for the two IUDs and on the Anatomy page. It uses the same state as the drawings, plus a mode and the last camera request. Only a gesture, a view change, Focus or Reset moves the camera.

- The drawing stays on screen until the model is ready, and returns if WebGL or a download fails.
- `ViewerAction` in `src/lib/viewer/actions.ts` is the vocabulary for outside callers such as Ask Ova.
- Models are unreviewed, so `/draft-models/` answers only in local development.

## The animated explainers

Every guide has a short animation, and the Anatomy page has an example cycle. Each scene is a function of one clock, so the same moment always gives the same picture.

- To preview films, plain wording and comparisons, keep `content/drafts/Ova-Plain-English.v1.json` beside the draft guides. Without it, guides fall back to the professional wording and still diagrams.
- Animations open paused. They pause off screen, in a hidden tab, and when a method, version or view changes.
- `ExplainerAction` in `src/lib/explainer/actions.ts` is the vocabulary for outside callers.
- Playback is slower under `npm run dev` than in a production build.

## Next step

Release is a separate decision. `content/clinic-mode.md` lists what has to happen before a patient uses this: clinical review, asset rights, privacy and security review, and deployment.
