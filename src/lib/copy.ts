import type { Breakpoint } from "@/hooks/useBreakpoint";
import type { ResultSummary } from "@/lib/types";
export type Variant = "long" | "short";
export type CopyKey =
  | "hint"
  | "load"
  | "demoSinger"
  | "difficultyEasy"
  | "difficultyNormal"
  | "difficultyHard"
  | "input"
  | "microphone"
  | "demo"
  | "difficulty"
  | "ignoreOctave"
  | "guide"
  | "backing"
  | "latency"
  | "performanceGroup"
  | "mixGroup"
  | "calibrate"
  | "testMic"
  | "micTestTitle"
  | "micTestBody"
  | "micTestHearing"
  | "micTestQuiet"
  | "micTestRecord"
  | "micTestRecording"
  | "micTestPlaying"
  | "micTestNote"
  | "calibrationIntroTitle"
  | "calibrationIntroBody"
  | "calibrationIntroNote"
  | "calibrationStart"
  | "calibrationCancel"
  | "calibrationListeningTitle"
  | "calibrationStreak"
  | "calibrationNoSound"
  | "calibrationResultTitle"
  | "calibrationResultBody"
  | "calibrationDone"
  | "calibrationTryAgain"
  | "calibrationFailedTitle"
  | "calibrationFailedBody"
  | "songPicker"
  | "save"
  | "start"
  | "stop"
  | "score"
  | "onPitch"
  | "tooHigh"
  | "tooLow"
  | "targetNote"
  | "saveImage"
  | "singAgain"
  | "close"
  | "settings"
  | "micError";
const copy: Record<CopyKey, Record<Variant, string>> = {
  hint: {
    long: "Use headphones so the backing track does not leak into the mic and confuse pitch detection. · You can also drag and drop song files onto this window.",
    short: "Use headphones.",
  },
  load: { long: "Load song files…", short: "Load files" },
  demoSinger: { long: "Demo singer (auto)", short: "Demo" },
  difficultyEasy: { long: "Easy", short: "Easy" },
  difficultyNormal: { long: "Normal", short: "Normal" },
  difficultyHard: { long: "Hard", short: "Hard" },
  input: { long: "Input", short: "Input" },
  microphone: { long: "Microphone", short: "Mic" },
  demo: { long: "Demo singer (auto)", short: "Demo" },
  difficulty: { long: "Difficulty", short: "Difficulty" },
  ignoreOctave: { long: "Ignore octave", short: "Ignore octave" },
  guide: { long: "Pitch guide", short: "Pitch guide" },
  backing: { long: "Backing track", short: "Backing track" },
  latency: { long: "Latency", short: "Latency" },
  performanceGroup: { long: "Performance", short: "Performance" },
  mixGroup: { long: "Mix", short: "Mix" },
  calibrate: { long: "Calibrate", short: "Calibrate" },
  testMic: { long: "Test mic", short: "Test mic" },
  micTestTitle: { long: "Test your mic", short: "Test your mic" },
  micTestBody: {
    long: "Say something or sing a note. The bars should move and the note should appear.",
    short: "Say something or sing a note. The bars should move and the note should appear.",
  },
  micTestHearing: { long: "We can hear you", short: "We can hear you" },
  micTestQuiet: {
    long: "Too quiet. Move closer to the mic or raise your input volume.",
    short: "Too quiet. Move closer to the mic or raise your input volume.",
  },
  micTestRecord: { long: "Record 4 s & play back", short: "Record & play back" },
  micTestRecording: { long: "Recording…", short: "Recording…" },
  micTestPlaying: { long: "Playing back…", short: "Playing back…" },
  micTestNote: { long: "Note", short: "Note" },
  calibrationIntroTitle: {
    long: "Calibrate mic delay",
    short: "Calibrate mic delay",
  },
  calibrationIntroBody: {
    long: "Clap or say 'ha' on every beat. Keep going until 4 beats in a row are heard.",
    short: "Clap or say 'ha' on every beat. Keep going until 4 beats in a row are heard.",
  },
  calibrationIntroNote: {
    long: "Use the same headphones or mic you'll sing with.",
    short: "Use the same headphones or mic you'll sing with.",
  },
  calibrationStart: { long: "Start", short: "Start" },
  calibrationCancel: { long: "Cancel", short: "Cancel" },
  calibrationListeningTitle: {
    long: "Follow this beat",
    short: "Follow this beat",
  },
  calibrationStreak: {
    long: "{N} of 4 in a row",
    short: "{N} of 4 in a row",
  },
  calibrationNoSound: {
    long: "We can't hear you yet. Clap louder or move closer to the mic.",
    short: "We can't hear you yet. Clap louder or move closer to the mic.",
  },
  calibrationResultTitle: {
    long: "Mic delay set to {N} ms",
    short: "Mic delay set to {N} ms",
  },
  calibrationResultBody: {
    long: "Scoring is now adjusted for your setup.",
    short: "Scoring is now adjusted for your setup.",
  },
  calibrationDone: { long: "Done", short: "Done" },
  calibrationTryAgain: { long: "Try again", short: "Try again" },
  calibrationFailedTitle: {
    long: "Couldn't hear you clearly",
    short: "Couldn't hear you clearly",
  },
  calibrationFailedBody: {
    long: "We couldn't catch 4 beats in a row. Clap louder, stay on the beat, and try again.",
    short: "We couldn't catch 4 beats in a row. Clap louder, stay on the beat, and try again.",
  },
  songPicker: { long: "Choose a song", short: "Choose a song" },
  save: { long: "Save take", short: "Save" },
  start: { long: "Start", short: "Start" },
  stop: { long: "Stop", short: "Stop" },
  score: { long: "SCORE", short: "SCORE" },
  onPitch: { long: "On pitch", short: "On pitch" },
  tooHigh: { long: "Too high", short: "High" },
  tooLow: { long: "Too low", short: "Low" },
  targetNote: { long: "Target note", short: "Target" },
  saveImage: { long: "Save image", short: "Save image" },
  singAgain: { long: "Sing again", short: "Sing again" },
  close: { long: "Close", short: "Close" },
  settings: { long: "Settings", short: "Settings" },
  micError: { long: "Microphone error: ", short: "Mic error: " },
};
export function t(key: CopyKey, v: Variant): string {
  return copy[key][v];
}
export function variantFor(bp: Breakpoint): Variant {
  return bp === "phone" ? "short" : "long";
}
export function formatSummary(s: ResultSummary, v: Variant): string {
  const bias =
    Math.abs(s.meanCents) < 15
      ? v === "long"
        ? "No overall pitch bias"
        : "No bias"
      : `${Math.round(Math.abs(s.meanCents))}¢ ${s.meanCents > 0 ? "sharp" : "flat"}`;
  if (v === "short")
    return `${bias} · ${s.tooHigh} high · ${s.tooLow} low · ${Math.round(s.voicedPct)}% voiced`;
  return `${bias === "No overall pitch bias" ? bias : `Overall ${bias}`} · ${s.tooHigh} note(s) too high · ${s.tooLow} note(s) too low · voiced ${Math.round(s.voicedPct)}%`;
}
