# 🎤 Karaoke Practice Visualizer

> 🇺🇸 English · [한국어](README.ko.md)

> A project that helps people **practice singing better at karaoke** by visualizing singing elements (pitch, rhythm, accents, *kkeokki* pitch ornaments, dynamics, nasality, …) together with the lyrics.
> KAIST Advanced Data Visualization (Fall 2026), Team J

What this repository contains right now is the **baseline**. Like the "perfect score" mode of Korean karaoke machines (TJ, KY), it shows the melody as note bars, **listens to your singing through the microphone in real time, and tells you whether you are currently too high or too low**. The richer visualizations we build next will be compared against this baseline.

![Singing screen: note bars, your pitch trace, the "too low · go up" hint, and the pitch gauge on the right](docs/images/play.jpg)

> **Note on the UI language:** the app's on-screen labels are in Korean. This README gives each label in Korean followed by its English meaning, e.g. `▶ 시작` (Start).

---

## Contents
1. [Quick start](#1-quick-start)
2. [Reading the screen](#2-reading-the-screen)
3. [Control panel](#3-control-panel)
4. [Adding your own songs (UltraStar format)](#4-adding-your-own-songs-ultrastar-format)
5. [How it works](#5-how-it-works)
6. [Code structure](#6-code-structure)
7. [Research notes](#7-research-notes)
8. [Limitations and next steps](#8-limitations-and-next-steps)

---

## 1. Quick start

There is nothing to install: no build step and no npm packages, just plain HTML/JavaScript. Because of browser security rules, however, double-clicking `index.html` will **not** work. You need to serve the folder from a **local web server**:

```bash
git clone https://github.com/seank021/karaoke.git
cd karaoke
python3 -m http.server 5180
```

Then open **http://localhost:5180** in a browser (Chrome recommended).

- **Sing with a microphone**: press `▶ 시작` (Start) or the space bar, and allow microphone access. If the backing track and guide tone come out of your speakers, the mic picks them up too and detection gets confused, so **headphones are strongly recommended**.
- **Try it without a microphone**: set `입력` (Input) at the top to **데모 가수 (자동)** (Demo singer, automatic) and press `▶ 시작`. A synthetic singer sings for you. On purpose, it sings one octave low, scoops up into notes, adds vibrato, and gets some notes wrong, so it is a good way to see how the display reacts.

> Browsers only allow microphone access on `localhost` or `https` pages. To open the app from another device you need https.

---

## 2. Reading the screen

| Element | Meaning |
|---|---|
| **Grey bars** | The notes you should sing. Vertical position = pitch, horizontal length = duration. They scroll from right to left. Bars with a **gold outline** are "golden notes" worth double points. |
| **Purple vertical line** | "Now" (the playhead). Sing a note when its bar reaches this line. |
| **Coloured line** | **The pitch of your voice**, as detected from the mic. 🟢 green = on pitch, 🔴 red = too high, 🔵 blue = too low. |
| **Green fill inside a bar** | The parts of that note you sang correctly. The more a bar is filled, the higher your score. |
| **Circle and arrow** | Your current pitch. When you are off, an arrow points toward the target note and a hint appears: **"▲ 낮아요 · 올리세요"** (too low, go up) or **"▼ 높아요 · 내리세요"** (too high, go down). |
| **Gauge on the right** | A tuner showing how far you are from the target in **cents (¢)**. 100¢ = one semitone. Inside the green band means correct. |
| **Lyrics** | The current line and the next line. The syllable being sung fills from left to right in light blue (gold for golden notes). Before a long rest ends, countdown dots appear to the left of the lyrics. |
| **PERFECT / GREAT / GOOD / TRY AGAIN** | A rating for each lyric line, shown when the line ends. |
| **SCORE (top right)** | Your running score, out of 100. |

When the song ends, a **results screen** appears:

![Results screen: score, summary sentence, and whole-song pitch graph](docs/images/result.jpg)

- The final score.
- A one-line summary (in Korean). For example, "전반적으로 30¢ 낮게 부름 · 높았던 음 1개 · 낮았던 음 2개 · 소리 낸 비율 98%" means "overall 30¢ flat · 1 note too high · 2 notes too low · voiced 98% of the time".
- **Whole-song pitch graph**: every note of the song with your pitch trace drawn on top, so you can see at a glance where you went flat or sharp.

---

## 3. Control panel

| Control | Description |
|---|---|
| **Song dropdown / `곡 파일 불러오기…`** (Load song files…) | Pick a song, or load your own song files (see section 4). You can also drag and drop files onto the window. |
| **`입력`** (Input) | `마이크` (Microphone) or `데모 가수 (자동)` (Demo singer, automatic). |
| **`난이도`** (Difficulty) | How many cents off still counts as correct: `쉬움` easy ±150¢, **`보통` normal ±75¢**, `어려움` hard ±35¢. |
| **`옥타브 무시`** (Ignore octave) | When on, singing one octave above or below still counts as correct. Needed when your range differs from the original singer, for example a man singing a woman's song. Karaoke machines do the same. |
| **`가이드`** (Guide) | Volume of the guide melody, played as a synthetic beep. |
| **`반주`** (Backing track) | Volume of the loaded mp3 backing track. |
| **`지연`** (Latency) | Compensates for microphone input delay (default 120 ms). **If your pitch line is always drawn to the right of (later than) the bars, increase this value.** Bluetooth earphones add a lot of delay and may need 200 ms or more. |
| **`기록 저장`** (Save recording) | Saves the take you just sang as a JSON file: pitch and loudness over time plus per-note hit counts. Useful for analysing user studies. |

---

## 4. Adding your own songs (UltraStar format)

An mp3 alone does not tell the app *which note to sing when*. So the app reads the **UltraStar `.txt` chart format**, the standard in karaoke games such as UltraStar Deluxe, Vocaluxe, Performous, and AllKaraoke.

**How to load**: click `곡 파일 불러오기…` (Load song files…) and select the `.txt` file **together with** its audio file (mp3/ogg/m4a/wav). Without audio, the song plays with the guide tone only.

**Format example** (start of `songs/demo-twinkle/twinkle.txt`):

```
#TITLE:Twinkle Twinkle Little Star (demo)
#ARTIST:Traditional (public domain)
#MP3:song.mp3        ← name of the audio file to load with it (optional)
#BPM:90              ← tempo. One beat = 60 / (BPM × 4) seconds
#GAP:2500            ← time (ms) at which beat 0 starts
: 0 3 0 Twin         ← note: start-beat  length  pitch  lyric
: 4 3 0 kle 
: 8 3 7 twin         ← pitch 0 = C4 (middle C), 7 = G4
...
* 24 7 7 star        ← '*' marks a golden note (double points)
- 34                 ← line break (next lyric line)
E                    ← end
```

| Line starts with | Meaning |
|---|---|
| `:` | Normal note |
| `*` | Golden note (double points) |
| `F` | Freestyle (not scored) |
| `R` / `G` | Rap / golden rap (pitch is ignored; any voiced sound counts) |
| `-` | Lyric line break |

The full spec is at https://usdx.eu/format/. Files with Korean lyrics are decoded automatically, whether UTF-8 or EUC-KR.

> Where to get chart files (public datasets, automatic generation from mp3, etc.) is covered in [docs/datasets.md](docs/datasets.md).

---

## 5. How it works

```
mic ──► Web Audio AnalyserNode ──► pitch detection (MPM) ──► octave folding ──► compare with target ──► display / score
          (2048-sample window)        (every frame, ~60 Hz)      (into ±6 semitones)   (within tolerance?)
```

1. **Pitch detection**: the mic signal is cut into windows of about 43 ms, and the **McLeod Pitch Method (MPM)** estimates the fundamental frequency (Hz). MPM works well on harmonic-rich sounds like the human voice. Frames that are too quiet or not periodic enough (breath, noise) count as "no voice". A median of the last 3 values keeps noise from making the line jump.
2. **Hz → note number**: the frequency is converted to a MIDI note number, e.g. 440 Hz = 69 (A4). Decimals are kept, so we know *what fraction* of a semitone you are off.
3. **Octave folding**: if your pitch is more than 6 semitones from the target, it is shifted by 12 semitones (one octave) at a time to the nearest octave.
4. **Latency compensation**: the app looks back in time by half the analysis window plus the mic latency, so it compares against the note that was due *when you actually made that sound*.
5. **Scoring** (a simplified version of UltraStar Deluxe's method):
   - On every frame during a note, it is a hit if `|your pitch − target pitch| ≤ tolerance`.
   - **Note score** = fraction of frames that hit. Hitting 90% or more gives that note full marks.
   - **Weight** = note length. Golden notes count double.
   - **Total score** = weighted average × 100.
   - **Line rating**: ≥ 90% PERFECT, ≥ 70% GREAT, ≥ 45% GOOD, below that TRY AGAIN.

---

## 6. Code structure

```
.
├── index.html            # page skeleton (control panel, canvas, results overlay)
├── style.css             # dark theme
├── js/
│   ├── app.js            # audio playback, real-time scoring, all canvas rendering
│   ├── pitch.js          # pitch detection (MPM), Hz↔MIDI, octave folding
│   └── ultrastar.js      # UltraStar .txt parser (+ automatic encoding detection)
├── songs/demo-twinkle/   # chart for a public-domain demo song
└── docs/
    ├── datasets.md           # survey of usable datasets and open-source tools
    ├── literature-survey.md  # literature survey: singing elements, practice, similar systems
    └── images/               # README screenshots
```

**Main flow of `js/app.js`**

| Function | What it does |
|---|---|
| `start()` / `stop()` | Starts and stops playback. Schedules the backing track (mp3) and the guide tone on the audio clock. |
| `scheduleAutoSinger()` | Builds the demo singer (a synthetic singer that makes mistakes on purpose). |
| `sense(t)` | Every frame: detects the mic pitch, compares it with the current note, records hits, and rates finished lines. |
| `draw()` | Draws the lane (note bars, trace, arrow), the gauge, the score, and the lyrics. |
| `showResults()` / `drawOverview()` | Draws the results screen and the whole-song pitch graph. |
| `exportRecording()` | Saves the take as JSON. |

To add a new visualization, compute the feature you need in `sense()` and store it (in `S.trail`), then draw it in `draw()`. For example, loudness (`rms`) is already recorded on every frame.

**Debugging**: in the browser console, `window.__karaoke.S` is the full app state and `window.__karaoke.settings` holds the settings.

---

## 7. Research notes

> The two documents below are currently written in Korean.

- **[docs/literature-survey.md](docs/literature-survey.md)**: a literature survey for deciding what to visualize.
  - The elements of singing (pitch, rhythm, vibrato, *kkeokki*, dynamics, registers, resonance, …)
  - Where amateurs usually go wrong
  - Practice and feedback theory (when real-time feedback helps and when it gets in the way)
  - Similar systems (MiruSinger, TextAlive, Japan's DAM precision scoring, …)
  - A **"singing element → measurable feature → visual encoding" candidate table**, plus research gaps
- **[docs/datasets.md](docs/datasets.md)**: usable datasets and open-source tools.
  - A table of which labels each dataset provides, per singing element
  - Recommended combination: GTSinger + AIHub 다음색 가이드보컬 (multi-timbre guide vocal dataset)
  - Korean data (CSD, AIHub) and ornament labels (Gugak-VocalSet, J-POP technique annotations)
  - Tools that generate charts from an mp3 automatically (UltraSinger, Demucs, WhisperX, …)

> Citations in the literature survey are marked [V] (verified) or [U] (unverified). Check the original source before citing anything marked [U]. The survey drafts were written with help from AI (Claude).

---

## 8. Limitations and next steps

**Current limitations**
- The pitch detector (MPM) is accurate on a clean voice but wobbles when the backing track leaks into the mic. That is why headphones are recommended.
- The guide melody is a synthetic tone (triangle wave), not a human voice.
- Scoring looks at pitch only. Rhythm (onset timing), loudness, and ornaments are not scored yet.
- For duet files, only the first part is read.

**Ideas for next steps**
- [ ] Extra per-note channels: dynamics (loudness), vibrato (rate and depth), onset-timing error, and **kkeokki / scoop contour** visualization
- [ ] Put singing information on the lyric glyphs themselves (weight = intensity, symbols = kkeokki / breath)
- [ ] Adjustable feedback level: real-time → summary after each section → hidden
- [ ] Swap in a deep-learning pitch detector (CREPE / PESTO)
- [ ] Conversion scripts from datasets (CSD, GTSinger) to UltraStar format
- [ ] Automatic chart generation from ordinary mp3s: vocal separation → pitch extraction → lyric alignment

---

### Open-source references
- [UltraStar Deluxe](https://github.com/UltraStar-Deluxe/USDX): chart format and scoring method
- [AllKaraoke](https://github.com/Asvarox/allkaraoke): web-based karaoke
- [pitchy](https://github.com/ianprime0509/pitchy): a JS implementation of the same MPM algorithm. This repository implements MPM itself, with no dependencies.
- P. McLeod & G. Wyvill, "A Smarter Way to Find Pitch", ICMC 2005
