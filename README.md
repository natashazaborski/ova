# Ova

Interactive birth control education for patients and clinicians.

**Status:** local prototype, milestone 1. All educational content is an unreviewed draft and is visible only in local development.

## Run it locally

You need Node.js 24.15 or later in the 24 line.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. No API keys or outside services are needed.

To see the guides, place the draft at `content/drafts/Ova-Content-Draft.json`. Git ignores that folder. Without the file, the site runs and shows its "not published yet" pages.

## Checks

| Command | What it checks |
| --- | --- |
| `npm run lint` | Code style and common mistakes |
| `npm run typecheck` | Types, including routes |
| `npm test` | Content validation, comparison rules, search and selection logic |
| `npm run build` | Production build |
| `npm run check:production` | Run after a build. No draft wording in the build output or in any response |
| `npm run test:e2e` | Browser journeys on desktop and phone. Run `npx playwright install chromium` once first |

## Where things live

| Path | Contents |
| --- | --- |
| `content/drafts/` | Keea's draft. Never committed, never edited by code |
| `content/reviewed/` | The approved release, once one exists |
| `src/lib/content/` | Validation, the content loader, selectors, comparison rules, search |
| `src/components/` | Screens' building blocks |
| `src/components/art/` | Original SVG illustrations and the 2D anatomy diagram |
| `src/fonts/` | Local fonts with their licences (SIL OFL) |
| `tests/` | Unit and browser tests |

## How unreviewed content stays private

1. `src/lib/content/library.ts` is the only file that reads content. It is server-only, and it reads the draft only when `NODE_ENV` is `development`.
2. Production reads `content/reviewed/library.json`. If that file exists but the library or any method is not approved, with a reviewer and a date, the build fails.
3. `npm run check:production` searches the build output and live responses for phrases from the draft.
4. Draft screens carry a "Draft · Not clinically reviewed" label.

The dev server shows drafts to anyone who can reach it. Do not expose it to the internet.

Every guide, card, comparison and search result comes from the same records. Wording, ranges and qualifiers are shown as written. To change medical text, change the source with Keea, not the code.

## Next milestone

Stage 3 of the master plan: one shared uterus scene with two selectable IUDs, linked to the text, with the current 2D diagram as its fallback. Groq answers, voice, accounts and analytics come later.
