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
  | "songPicker"
  | "save"
  | "start"
  | "stop"
  | "score"
  | "onPitch"
  | "tooHigh"
  | "tooLow"
  | "targetNote"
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
  difficultyEasy: { long: "Easy ±150¢", short: "Easy" },
  difficultyNormal: { long: "Normal ±75¢", short: "Normal" },
  difficultyHard: { long: "Hard ±35¢", short: "Hard" },
  input: { long: "Input", short: "Input" },
  microphone: { long: "Microphone", short: "Mic" },
  demo: { long: "Demo singer (auto)", short: "Demo" },
  difficulty: { long: "Difficulty", short: "Difficulty" },
  ignoreOctave: { long: "Ignore octave", short: "Ignore octave" },
  guide: { long: "Guide", short: "Guide" },
  backing: { long: "Backing", short: "Backing" },
  latency: { long: "Latency", short: "Latency" },
  songPicker: { long: "Choose a song", short: "Choose a song" },
  save: { long: "Save take", short: "Save" },
  start: { long: "Start", short: "Start" },
  stop: { long: "Stop", short: "Stop" },
  score: { long: "SCORE", short: "SCORE" },
  onPitch: { long: "On pitch", short: "On pitch" },
  tooHigh: { long: "Too high", short: "High" },
  tooLow: { long: "Too low", short: "Low" },
  targetNote: { long: "Target note", short: "Target" },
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
