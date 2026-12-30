# Narration: what exists, what is missing, how to add it

**No recordings exist yet.** The player is silent, says "No sound yet", and shows every word as a caption. It never substitutes the device's own voice.

## Why it sounded robotic

The player used the browser's built-in speech. On the development computer that means two older Windows voices, Microsoft David and Microsoft Zira. No setting makes those sound natural, so they are gone from the player. **Read aloud** in Ask Ova still uses a device voice, because it reads answers that cannot be recorded in advance.

## Making the recordings

1. Run `npm run narration:sheet`. It writes the scripts to `content/drafts/audio/reading-sheet.md`, which Git ignores, and lists what is missing.
2. Record one warm, conversational adult voice in Canadian English. Use a person who has signed a release, or a voice service the project already has permission to use. No cloned voices.
3. Read the script word for word. The captions are the script, so a changed word is a mismatch.
4. Save each file in `content/drafts/audio/` under the name below. MP3, M4A, OGG and WAV work.
5. Listen to every take all the way through. Check I-U-D, L-H, F-S-H and S-T-I are said as letters.
6. Add an entry to `content/drafts/audio/tracks.json`, with your name and the date you listened:

```json
{
  "schemaVersion": 1,
  "tracks": {
    "patch": {
      "file": "patch.mp3",
      "narrator": "Who is speaking",
      "permission": "Signed release, date",
      "heardBy": "Who listened",
      "heardAt": "2027-01-05",
      "script": "the script hash from the reading sheet",
      "cues": [
        { "step": "skin", "start": 0, "end": 7.8 },
        { "step": "messenger", "start": 7.8, "end": 13.9 },
        { "step": "ovary", "start": 13.9, "end": 22.4 },
        { "step": "outcome", "start": 22.4, "end": 30.1 }
      ]
    }
  }
}
```

Each cue is the second a part starts and ends. The picture then follows the voice, including pause, seek, replay and speed.

**A track stays silent if** nobody has listened to it, its script hash no longer matches the captions, its cues do not match the parts, or the file is missing. A production build never serves it.

## If a voice service is used

Nothing has been sent to one. Groq is set up in this project for Ask Ova and for turning speech into text. Using it, or anyone else, to make narration would send draft medical wording to them and may cost money. That needs a decision first.

## Missing files

**Guides and the example cycle (17), first priority**

- `combined-pill.mp3`
- `patch.mp3`
- `ring.mp3`
- `shot.mp3`
- `implant.mp3`
- `mini-pill.norethindrone.mp3`
- `mini-pill.drospirenone.mp3`
- `hormonal-iud.mp3`
- `copper-iud.mp3`
- `condoms.external.mp3`
- `condoms.internal.mp3`
- `emergency.levonorgestrel.mp3`
- `emergency.ulipristal.mp3`
- `emergency.copper.mp3`
- `permanent.blocked.mp3`
- `permanent.removed.mp3`
- `cycle.mp3`

**Science versions (5)**

- `combined-pill.science.mp3`
- `patch.science.mp3`
- `ring.science.mp3`
- `shot.science.mp3`
- `implant.science.mp3`

**Comparisons (45).** The first three have full scripts. Record those next.

- `combined-pill--hormonal-iud.mp3`
- `combined-pill--copper-iud.mp3`
- `patch--ring.mp3`
- `combined-pill--patch.mp3`
- `combined-pill--ring.mp3`
- `combined-pill--mini-pill.mp3`
- `combined-pill--shot.mp3`
- `combined-pill--implant.mp3`
- `combined-pill--condoms.mp3`
- `combined-pill--permanent.mp3`
- `patch--mini-pill.mp3`
- `patch--shot.mp3`
- `patch--implant.mp3`
- `patch--hormonal-iud.mp3`
- `patch--copper-iud.mp3`
- `patch--condoms.mp3`
- `patch--permanent.mp3`
- `ring--mini-pill.mp3`
- `ring--shot.mp3`
- `ring--implant.mp3`
- `ring--hormonal-iud.mp3`
- `ring--copper-iud.mp3`
- `ring--condoms.mp3`
- `ring--permanent.mp3`
- `mini-pill--shot.mp3`
- `mini-pill--implant.mp3`
- `mini-pill--hormonal-iud.mp3`
- `mini-pill--copper-iud.mp3`
- `mini-pill--condoms.mp3`
- `mini-pill--permanent.mp3`
- `shot--implant.mp3`
- `shot--hormonal-iud.mp3`
- `shot--copper-iud.mp3`
- `shot--condoms.mp3`
- `shot--permanent.mp3`
- `implant--hormonal-iud.mp3`
- `implant--copper-iud.mp3`
- `implant--condoms.mp3`
- `implant--permanent.mp3`
- `hormonal-iud--copper-iud.mp3`
- `hormonal-iud--condoms.mp3`
- `hormonal-iud--permanent.mp3`
- `copper-iud--condoms.mp3`
- `copper-iud--permanent.mp3`
- `condoms--permanent.mp3`
