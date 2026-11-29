# GTSinger tools

Scripts that turn the [GTSinger](https://huggingface.co/datasets/AaronZ345/GTSinger) singing corpus
(Zhang et al., NeurIPS 2024 Datasets & Benchmarks) into files the app already loads: an UltraStar
`.txt` chart per take plus a sidecar JSON with technique data. Python 3.10+, standard library only.

## License

GTSinger is licensed **CC BY-NC-SA 4.0** (non-commercial, attribution, share-alike), and the songs
are real recordings of existing songs. A converted subset (one clip per song, 12 pairs, no audio) is
committed in `public/songs/fixture-technique/` with a `LICENSE.md` that carries the attribution and
the share-alike terms for those files. Anything else you download or convert goes to `tools/data/`
and `public/songs/gtsinger/`, which are gitignored: **do not commit them.** To add pairs to the
committed fixtures, run the converter with `--out public/songs/fixture-technique` and keep the
`LICENSE.md` there. No audio is downloaded.

## Usage

```bash
python3 tools/gtsinger_fetch.py --languages Korean,English --clips 1   # text files only, ~2 MB
python3 tools/gtsinger_convert.py                                      # writes public/songs/gtsinger/ (gitignored)
python3 -m unittest discover -s tools/tests                            # converter tests
```

- `gtsinger_fetch.py` picks, for each technique folder, the song with the fewest clips that has a
  `Control_Group` and a technique group, and downloads its first `--clips` clips (`.json`,
  `.TextGrid`, `.musicxml`). Use `--song "Vibrato=<song name>"` to choose a song and
  `--techniques Vibrato,Breathy` to limit techniques.
- `gtsinger_convert.py` reads the per-take JSON (word/phoneme alignment, MIDI note segments,
  per-phoneme technique flags, style labels). It merges note segments into notes (same pitch
  within 30 ms, split where a repeated pitch starts a new syllable, notes under 50 ms dropped),
  puts one syllable on each note (`~` for extra notes), and starts a new line after 0.6 s of
  silence. Timing is the real sung timing of that take at 10 ms per beat (`#BPM:1500`, `#GAP:0`),
  so technique spans line up with the recording. It cross-checks the pitches against the
  MusicXML score and prints a warning if the match is below 0.7.
- A clip of a song is a *pair*: the control take and the technique take with the same clip number.
  Mixed voice and falsetto share one GTSinger folder and each pairs with the same control take.

## Output

```
<out>/
  index.json                      manifest: every pair, with file paths and MusicXML match ratios
  <pair-id>/control.txt|json      natural-singing take
  <pair-id>/technique.txt|json    technique take
```

`<pair-id>` is `<ko|en>-<technique>-<song-slug>-<clip>`. Song titles without a readable ASCII
slug (for example Korean titles) use `s` plus a 6-character hash.

## Sidecar schema (version 1)

The sidecar is loaded next to the `.txt` by `parseSidecar` (`src/core/ultrastar.ts`) and appears as
`Song.technique`. All times are seconds from the start of the clip, the same timeline as the `.txt`.

```jsonc
{
  "technique": {
    "schema": "karaoke-technique",
    "version": 1,
    "take": {
      "id": "ko-vibrato-s751897-0000/technique",
      "songId": "ko-s751897",
      "title": "<song title>",
      "clip": "0000",
      "singer": "KO-Soprano-1",
      "language": "Korean",
      "technique": "vibrato",          // technique this pair demonstrates (control takes carry it too)
      "group": "technique",            // "control" | "technique"
      "style": { "singingMethod": "pop", "pace": "slow", "range": "medium", "emotion": "sad" },
      "duration": 22.592
    },
    "pair": {                          // link between the control take and the technique take
      "role": "technique",             // same value as take.group
      "partner": { "id": "<pair-id>/control", "txt": "control.txt", "json": "control.json" }
    },                                 // partner paths are relative to this file's folder
    "words": [                         // word and phoneme alignment, including <SP>/<AP> silences
      { "text": "도", "t0": 0.95, "t1": 1.45, "silence": false,
        "phonemes": [{ "text": "t", "t0": 0.95, "t1": 1.04 }] }
    ],
    "spans": [                         // technique labels
      { "technique": "vibrato", "word": 15, "phonemes": ["a"], "t0": 9.3, "t1": 10.75 }
    ],                                 // "word" indexes into "words"; consecutive labelled phonemes of one word form one span
    "license": { "name": "CC BY-NC-SA 4.0", "url": "...", "source": "...", "citation": "..." }
  }
}
```

- `technique` values: `mixed_voice`, `falsetto`, `breathy`, `pharyngeal`, `vibrato`, `glissando`.
- Spans come from the dataset's phoneme-level labels as released. Control takes can also contain
  labelled phonemes, so spans appear in both takes of a pair.
- Unknown versions and malformed entries are dropped by the parser rather than throwing.
- Style labels are global per take.
