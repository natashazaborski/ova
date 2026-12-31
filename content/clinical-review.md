# How clinical review works

For Natasha and Keea, and for whoever edits the guides next. This file quotes no draft wording. The packet itself does, so it stays in `content/drafts/review/`, which Git ignores.

## After you edit something

```bash
npm run content:audit             # what changed, and what rests on it
npm run content:frames            # redraw the pictures in the packet (needs npm run dev for the 3D views)
npm run content:audit -- --accept # make this the new baseline, once you are happy
```

The audit changes no guide and approves nothing. Run twice with no edits, it reports nothing.

## The packet

| File, in `content/drafts/review/` | For |
| --- | --- |
| `Review-Summary.md` | Start here. The five decisions that matter most, counts and gaps |
| `IUD-Review.md` | The first full packet for a clinician. About 20 minutes |
| `Proposed-Corrections.md` | Each suggested change: now, suggested, why, and the sources read |
| `Claims.csv` | Every line, with its evidence and empty columns for the reviewer. Opens in a spreadsheet |
| `Visual-Review.md` | What each picture implies, with a frame and a question |
| `Changes-Since-Review.md` | What moved since the baseline |
| `evidence.mjs` | The findings and sources behind all of the above. Edit this to add evidence |
| `decisions.json` | Recorded human decisions. Empty |

Notes typed in the reviewer columns of `Claims.csv` are kept when the audit runs again. They are notes. They do not approve anything.

## Two separate questions

**What do sources say?** Supported, partial, conflicting or unverified. Unverified means nobody has checked yet, not that a line is wrong.

**What did a person decide?** Draft, pending review, changes requested, approved, stale or withdrawn. Only an entry in `decisions.json` can say approved, and only with all of these: `state`, `reviewer`, `role`, `scope`, `date`, and `basis`. Copy that last one from the `approval_basis` column of `Claims.csv`. It is a fingerprint of the exact words, everything under them and the sources used. If any of those change, the item turns stale by itself. Everything else stays approved.

## What rests on what

Each line has an ID that survives moving and rewording. The audit follows a changed line to its films, drawings, 3D parts, comparison lines, Ask Ova passages, handout and QR page. A change to layout alone asks for a look at the page, not a new medical review.

## Taking something back

Approved guides are separate files in `content/reviewed/`, so editing a draft never touches them. To withdraw something that was approved, add `content/reviewed/withdrawn.json`:

```json
{ "schemaVersion": 1, "methods": ["patch"], "passages": [], "decidedBy": "Name, role", "decidedAt": "2027-01-15" }
```

- Handouts, old QR links and Ask Ova obey it on the next request.
- Guide and comparison pages are built ahead of time, so **they need a rebuild**.
- A withdrawal file that cannot be read shuts the guides. It never falls back to a draft.
