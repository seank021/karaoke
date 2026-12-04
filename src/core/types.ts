// Shared contracts. Every module (lib, renderers, components) builds against these types.

/** One UltraStar note. Times are in seconds from song start; midi is an absolute MIDI number. */
export interface Note {
  type: string; // ':' normal, '*' golden, 'F' freestyle, 'R' rap, 'G' golden rap
  start: number; // beats
  length: number; // beats
  pitch: number; // UltraStar pitch, 0 = C4
  text: string;
  t0: number;
  t1: number;
  midi: number;
  line: number;
  golden: boolean;
  rap: boolean;
  free: boolean;
  weight: number;
  idx: number;
  part: number;
}

export interface Part {
  id: string;
  name: string;
  lines: Note[][];
  notes: Note[];
}

export type TechniqueName =
  | "mixed_voice"
  | "falsetto"
  | "breathy"
  | "pharyngeal"
  | "vibrato"
  | "glissando";

export interface TechniquePhoneme {
  text: string;
  t0: number;
  t1: number;
}

export interface TechniqueWord {
  text: string;
  t0: number;
  t1: number;
  silence: boolean;
  phonemes: TechniquePhoneme[];
}

/** One run of consecutive phonemes of a word that carry the same technique label. */
export interface TechniqueSpan {
  technique: TechniqueName;
  word: number; // index into TechniqueData.words
  phonemes: string[];
  t0: number;
  t1: number;
}

/** Technique data from the sidecar JSON (docs/technique-sidecar.md, version 1). */
export interface TechniqueData {
  version: 1;
  take: {
    id: string;
    songId: string;
    title: string;
    clip: string;
    singer: string;
    language: string;
    technique: TechniqueName; // technique this pair demonstrates
    group: "control" | "technique";
    style: { singingMethod: string; pace: string; range: string; emotion: string };
    duration: number;
  };
  pair: {
    role: "control" | "technique";
    partner: { id: string; txt: string; json: string };
  };
  words: TechniqueWord[];
  spans: TechniqueSpan[];
  license?: { name: string; url: string; source: string; citation: string };
}

export interface Song {
  header: Record<string, string>;
  title: string;
  artist: string;
  bpm: number;
  gap: number;
  beatSec: number;
  audioFile: string | null;
  parts: Part[];
  lines: Note[][];
  notes: Note[];
  duration: number;
  pitchContour?: { t: number; midi: number | null }[];
  technique?: TechniqueData;
  annotations?: {
    chunks?: { id: string; label: string; t0: number; t1: number }[];
    riffs?: { id: string; label: string; t0: number; t1: number; chunkIds?: string[] }[];
  };
}

/** A song plus its decoded backing track (null = guide tone only). */
export interface SongEntry {
  id: string;
  song: Song;
  audioBuffer: AudioBuffer | null;
}

export type InputMode = "mic" | "auto";
export type InputProfile = "headphones" | "speakers";

export interface Settings {
  tol: number; // allowed deviation in semitones (0.75 = ±75 cents)
  fold: boolean; // ignore octave
  latency: number; // seconds of mic / Bluetooth latency compensation
  guideVol: number; // 0..1
  musicVol: number; // 0..1
  inputMode: InputMode;
  inputProfile: InputProfile;
  rate: number;
  loop: { enabled: boolean; start: number; end: number };
}

export const DEFAULT_SETTINGS: Settings = {
  tol: 0.75,
  fold: true,
  latency: 0.12,
  guideVol: 0.5,
  musicVol: 0.8,
  inputMode: "mic",
  inputProfile: "speakers",
  rate: 1,
  loop: { enabled: false, start: 0, end: 0 },
};

export interface PitchResult {
  freq: number | null;
  clarity: number;
  rms: number;
}

/** A pitch result stamped at the audio-clock time in the middle of its window. */
export interface PitchReading extends PitchResult {
  time: number;
  noiseFloor?: number;
}

/** One analysed audio frame, already aligned to song time. */
export interface Detection {
  t: number;
  midi: number | null;
  folded: number | null;
  target: number;
  diff: number | null; // semitones vs. target (null = unvoiced)
  active: number; // index of the active note, -1 if none
  rms: number;
}

export interface NoteStat {
  frames: number;
  hits: number;
  devSum: number;
  devN: number;
  segs: [number, number][]; // time spans in which the singer was on pitch
}

export interface Popup {
  text: string;
  color: string;
  at: number; // song time the popup was triggered
}

/** Everything a renderer needs to draw one stage frame. Owned/mutated by the session. */
export interface RenderState {
  song: Song;
  t: number; // current song time (s)
  playing: boolean;
  trail: Detection[];
  noteStats: NoteStat[];
  live: Detection | null;
  popup: Popup | null;
  view: { lo: number; hi: number }; // visible MIDI range, smoothed by the renderer
  score: number; // 0..100
  settings: Settings;
}

/** Canvas size info. `compact` = phone-sized: smaller fonts, fewer labels, fewer lyric lines. */
export interface CanvasSize {
  w: number; // CSS px
  h: number; // CSS px
  dpr: number;
  compact: boolean;
}

/** Data shown on the results dialog. */
export interface ResultData {
  score: number; // 0..100
  summary: ResultSummary;
}

export interface ResultSummary {
  meanCents: number; // signed average deviation (negative = flat)
  tooHigh: number; // notes
  tooLow: number; // notes
  voicedPct: number; // 0..100
}

/** Recorded microphone audio from a take, aligned to song time. */
export interface RecordedTakeAudio {
  blob: Blob;
  mimeType: string;
  startSongTime: number;
}
