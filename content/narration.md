# Narration: how it is made, checked and played

Every film has a finished recording: the guides, the science versions, the cycle and all 45 comparisons. They are made on a developer's computer with [Kokoro 82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) (Apache 2.0). No script leaves that computer, nothing is made while a visitor waits, and visitors only ever download finished files.

**No person has approved any take yet.** They play in the private development build only, so that somebody can listen. A production build serves none of them.

## Commands

| Command | What it does |
| --- | --- |
| `npm run generate:audio` | Makes every recording that is missing, or whose script, voice or recipe changed |
| `npm run generate:audio -- --method=patch` | One method's films |
| `npm run generate:audio -- --pair=patch,ring` | One comparison |
| `npm run generate:audio -- --audition` | The patch in both voices, at 0.96 and normal speed |
| `npm run generate:audio -- --method=patch --voice=af_bella` | The other voice. It is remembered for that film |
| `npm run generate:audio -- --list` | What would be made, without making it |
| `npm run check:audio` | Checks every file, and listens to it with a local speech-to-text model. Add `-- --quick` to skip listening |
| `npm run narration:sheet` | Writes a private sheet to follow while listening |

The first run downloads about 90 MB for the voice and 80 MB for the listener, into `content/drafts/audio/.models`. Speech takes about twice as long to make as to play.

## Where things are

Everything is in `content/drafts/audio`, which Git ignores: WAV files named `film.voice.revision.wav`, and `tracks.json`, which lists each one with its voice, script hash, length, checksum and cues. The revision is in the name, so no browser can keep playing an old take.

## How it stays in time

Each part of a script is spoken on its own, so its start and end are known exactly. Those are the cues. The film's length, its captions and its steps all come from them. While it plays, the picture follows the recording's own position, through pause, skip, speed, replay and repeat.

If a caption changes, its recording no longer matches the script hash and goes silent at once. `npm run generate:audio` then makes that one again.

## Words it needs help with

I-U-D, L-H, F-S-H and S-T-I are spelled out. Drospirenone, norethindrone and ulipristal are respelled in [scripts/audio/kokoro.mjs](../scripts/audio/kokoro.mjs), because the voice misread them. Captions are never changed.

## Before a take can be public

1. Run `npm run narration:sheet`, and listen to the whole take against it.
2. In `tracks.json`, put your name in `heardBy` and the date in `heardAt`. No program fills these in.
3. The wording itself needs clinical approval, like every other draft.
4. Making it again clears both, because it is a different take.

`check:audio` finds missing, repeated and wrong words. It cannot tell whether a voice sounds kind, or a drug name sounds right.

## Rules that have not changed

- No sound starts until someone presses Play. Clinic mode has none.
- The browser's own voice is never used for a film. If a file will not play, the captions carry on, and there is a **Try again** button.
- A film with no recording shows no sound button.
