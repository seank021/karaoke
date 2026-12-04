import type { Breakpoint } from "@/hooks/useBreakpoint";
import type { ResultSummary } from "@/core/types";
import { classifyMicrophoneError, type MicrophoneFailure } from "@/core/microphone";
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
  | "microphoneDevice"
  | "inputProfile"
  | "headphones"
  | "headphonesDescription"
  | "speakers"
  | "speakersDescription"
  | "defaultMicrophone"
  | "savedMicrophone"
  | "unnamedMicrophone"
  | "demo"
  | "difficulty"
  | "ignoreOctave"
  | "guide"
  | "backing"
  | "latency"
  | "latencyCalibrated"
  | "latencyEstimated"
  | "highLatencyWarning"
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
  | "calibrationNoSoundClap"
  | "calibrationResultTitle"
  | "calibrationResultBody"
  | "calibrationDone"
  | "calibrationTryAgain"
  | "calibrationClap"
  | "calibrationClapBody"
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
  | "micError"
  | "micErrorTitle"
  | "micBlocked"
  | "micNotFound"
  | "micInUse"
  | "micNeedsHttps"
  | "micUnknown"
  | "micDisconnected"
  | "micProcessingMismatch"
  | "pitchProcessorFailed"
  | "speed"
  | "abLoop"
  | "loopStart"
  | "loopEnd"
  | "replayTake"
  | "hearVoice"
  | "replayNoAudio"
  | "replayWrongSong"
  | "replayInvalidFile";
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
  microphoneDevice: { long: "Mic device", short: "Mic device" },
  inputProfile: { long: "Listening setup", short: "Setup" },
  headphones: { long: "Headphones", short: "Headphones" },
  headphonesDescription: {
    long: "Uses the microphone signal without browser processing.",
    short: "No browser processing.",
  },
  speakers: { long: "Speakers", short: "Speakers" },
  speakersDescription: {
    long: "Reduces backing-track echo and adjusts microphone gain.",
    short: "Reduces echo and adjusts gain.",
  },
  defaultMicrophone: { long: "System default", short: "Default mic" },
  savedMicrophone: { long: "Saved microphone", short: "Saved mic" },
  unnamedMicrophone: { long: "Microphone {N}", short: "Mic {N}" },
  demo: { long: "Demo singer (auto)", short: "Demo" },
  difficulty: { long: "Difficulty", short: "Difficulty" },
  ignoreOctave: { long: "Ignore octave", short: "Ignore octave" },
  guide: { long: "Pitch guide", short: "Pitch guide" },
  backing: { long: "Backing track", short: "Backing track" },
  latency: { long: "Latency", short: "Latency" },
  latencyCalibrated: { long: "{N} ms calibrated", short: "{N} ms set" },
  latencyEstimated: { long: "{N} ms estimated", short: "{N} ms est." },
  highLatencyWarning: {
    long: "High audio delay detected. Bluetooth earphones are a likely cause; use wired headphones for better timing.",
    short: "High delay detected. Bluetooth may be the cause; try wired headphones.",
  },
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
    long: "We'll play a few beeps and listen for them through your speakers. Stay quiet and keep the volume up.",
    short: "We'll play a few beeps and listen for them through your speakers. Stay quiet and keep the volume up.",
  },
  calibrationIntroNote: {
    long: "Headphones won't work for this. Use speakers, or clap along instead.",
    short: "Headphones won't work for this. Use speakers, or clap along instead.",
  },
  calibrationStart: { long: "Start", short: "Start" },
  calibrationCancel: { long: "Cancel", short: "Cancel" },
  calibrationListeningTitle: {
    long: "Listening for the beeps",
    short: "Listening for the beeps",
  },
  calibrationStreak: {
    long: "{N} of 4 in a row",
    short: "{N} of 4 in a row",
  },
  calibrationNoSoundClap: {
    long: "Sound not detected? Clap louder or move closer to the mic.",
    short: "Sound not detected? Clap louder or move closer to the mic.",
  },
  calibrationNoSound: {
    long: "Sound not detected? Turn the volume up.",
    short: "Sound not detected? Turn the volume up.",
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
  calibrationClap: { long: "Clap along instead", short: "Clap instead" },
  calibrationClapBody: {
    long: "Clap or say 'ha' on every beat. Keep going until 4 beats in a row are heard.",
    short: "Clap or say 'ha' on every beat. Keep going until 4 beats in a row are heard.",
  },
  calibrationFailedTitle: {
    long: "Couldn't hear the beeps",
    short: "Couldn't hear the beeps",
  },
  calibrationFailedBody: {
    long: "The beeps never reached the mic. Turn the speakers up and try again, or clap along instead.",
    short: "The beeps never reached the mic. Turn the speakers up and try again, or clap along instead.",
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
  micErrorTitle: { long: "Microphone error", short: "Mic error" },
  micBlocked: {
    long: "Microphone access is blocked. Allow microphone access in your browser's site settings, then try again.",
    short: "Mic access is blocked. Allow it in your browser's site settings, then try again.",
  },
  micNotFound: {
    long: "No microphone was found. Connect a microphone, then try again.",
    short: "No mic was found. Connect one, then try again.",
  },
  micInUse: {
    long: "The microphone is in use by another app. Close the other app or release its microphone, then try again.",
    short: "The mic is in use by another app. Close it there, then try again.",
  },
  micNeedsHttps: {
    long: "Microphone access requires HTTPS. Open this page over https:// or use localhost, then try again.",
    short: "Mic access requires HTTPS. Use https:// or localhost, then try again.",
  },
  micUnknown: {
    long: "The microphone could not be opened. Check that it is connected and allowed, then try again.",
    short: "The mic could not be opened. Check its connection and permission, then try again.",
  },
  micDisconnected: {
    long: "Microphone disconnected. Reconnect it, then press Start to use the default microphone.",
    short: "Microphone disconnected. Reconnect it, then press Start.",
  },
  micProcessingMismatch: {
    long: "Your browser could not apply all microphone processing settings. Pitch detection may be less accurate.",
    short: "Some mic processing settings could not be applied.",
  },
  pitchProcessorFailed: {
    long: "Pitch processing could not start.",
    short: "Pitch processing could not start.",
  },
  speed: { long: "Speed", short: "Speed" },
  abLoop: { long: "A-B loop", short: "A-B loop" },
  loopStart: { long: "Loop start", short: "Start" },
  loopEnd: { long: "Loop end", short: "End" },
  replayTake: { long: "Replay take", short: "Replay" },
  hearVoice: { long: "Hear voice", short: "Hear voice" },
  replayNoAudio: {
    long: "This take file has no audio and cannot be replayed.",
    short: "This take file has no audio.",
  },
  replayWrongSong: {
    long: "This take is for \"{title}\". Load that song first to replay it.",
    short: "Load \"{title}\" to replay this take.",
  },
  replayInvalidFile: {
    long: "Could not read take file: {reason}",
    short: "Could not read take file.",
  },
};
export function t(key: CopyKey, v: Variant): string {
  return copy[key][v];
}

const failureKeys: Record<MicrophoneFailure, CopyKey> = {
  blocked: "micBlocked",
  "not-found": "micNotFound",
  "in-use": "micInUse",
  insecure: "micNeedsHttps",
  unknown: "micUnknown",
};

export function microphoneFailureMessage(error: unknown, variant: Variant = "long"): string {
  const secureContext = typeof window === "undefined" ? undefined : window.isSecureContext;
  return t(
    failureKeys[classifyMicrophoneError(error, { secureContext })],
    variant,
  );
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
