import type { InputMode, InputProfile, Settings, Song } from "@/core/types";
import { readZip } from "@/core/zip";

export const TAKE_VERSION = 2;
/** 64 kbps keeps a 4-minute mono voice recording under 2 MB (well below the 5 MB target). */
export const TAKE_AUDIO_BITRATE = 64_000;

export const TAKE_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
] as const;

const FALLBACK_AUDIO_NAMES = ["voice.webm", "voice.mp4", "voice.m4a", "voice.ogg"] as const;

export interface TakeAudioMetadata {
  file: string;
  mimeType: string;
  startSongTime: number;
  from?: number;
}

export interface TakeBundleData {
  version?: number;
  route: string;
  variants: string[];
  rate: number;
  loop: { enabled: boolean; start: number; end: number };
  inputMode?: InputMode;
  inputProfile?: InputProfile;
  micDelay?: number;
  micName?: string | null;
  appliedInputSettings?: Partial<Record<"echoCancellation" | "noiseSuppression" | "autoGainControl", boolean>> | null;
  audio?: TakeAudioMetadata;
  song: { title: string; artist: string; bpm: number; gap: number };
  settings: Partial<Settings>;
  score: number;
  notes: unknown[];
  trail: unknown[];
}

export type ParsedTakeFile =
  | {
      kind: "bundle";
      data: TakeBundleData;
      audioBytes: Uint8Array;
      audioFile: string;
      audioMimeType: string;
    }
  | {
      kind: "no-audio";
      reason: "legacy-json" | "missing-audio";
    };

export function pickRecordingMimeType(
  isSupported: (mime: string) => boolean = (mime) =>
    typeof MediaRecorder !== "undefined" &&
    typeof MediaRecorder.isTypeSupported === "function" &&
    MediaRecorder.isTypeSupported(mime),
): string | undefined {
  return TAKE_MIME_CANDIDATES.find((mime) => isSupported(mime));
}

export function audioFilenameForMimeType(mimeType?: string): string {
  if (mimeType && /mp4|m4a/i.test(mimeType)) return "voice.mp4";
  return "voice.webm";
}

function isJsonText(bytes: Uint8Array): boolean {
  for (let i = 0; i < Math.min(bytes.length, 64); i++) {
    const b = bytes[i];
    if (b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d) continue;
    return b === 0x7b; // '{'
  }
  return false;
}

/** Parse a dropped/selected take file (.zip bundle or legacy .json). */
export function parseTakeFile(filename: string, bytes: Uint8Array): ParsedTakeFile {
  if (/\.json$/i.test(filename) || isJsonText(bytes)) {
    const parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") {
      throw new Error("Invalid take JSON");
    }
    return { kind: "no-audio", reason: "legacy-json" };
  }

  const entries = readZip(bytes);
  const takeBytes = entries.get("take.json");
  if (!takeBytes) {
    throw new Error("Archive is missing take.json");
  }
  const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(takeBytes)) as TakeBundleData;
  if (!data || typeof data !== "object" || !data.song) {
    throw new Error("Invalid take.json metadata");
  }

  const preferredName = data.audio?.file;
  const audioFile =
    (preferredName && entries.has(preferredName) ? preferredName : undefined) ??
    FALLBACK_AUDIO_NAMES.find((name) => entries.has(name));

  if (!audioFile) {
    return { kind: "no-audio", reason: "missing-audio" };
  }
  const audioBytes = entries.get(audioFile);
  if (!audioBytes || audioBytes.length === 0) {
    return { kind: "no-audio", reason: "missing-audio" };
  }

  return {
    kind: "bundle",
    data,
    audioBytes,
    audioFile,
    audioMimeType: data.audio?.mimeType ?? (audioFile.endsWith(".mp4") ? "audio/mp4" : "audio/webm"),
  };
}

function normalizeText(value: string | undefined | null): string {
  return (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Check whether a loaded Song matches the song recorded in take.json. */
export function matchesTakeSong(
  song: Pick<Song, "title" | "artist">,
  takeSong?: { title?: string; artist?: string } | null,
): boolean {
  if (!takeSong?.title) return false;
  if (normalizeText(song.title) !== normalizeText(takeSong.title)) return false;
  const a = normalizeText(song.artist);
  const b = normalizeText(takeSong.artist);
  if (a && b && a !== b) return false;
  return true;
}

/**
 * Restore take conditions that affect scoring without overwriting user mix volumes.
 * Always keeps the user's current guideVol/musicVol.
 */
export function replaySettingsFromTake(take: TakeBundleData, current: Settings): Settings {
  const s = take.settings ?? {};
  const loop = take.loop ?? s.loop ?? current.loop;
  return {
    tol: typeof s.tol === "number" ? s.tol : current.tol,
    fold: typeof s.fold === "boolean" ? s.fold : current.fold,
    latency:
      typeof take.micDelay === "number"
        ? take.micDelay
        : typeof s.latency === "number"
          ? s.latency
          : current.latency,
    guideVol: current.guideVol,
    musicVol: current.musicVol,
    inputMode: take.inputMode ?? s.inputMode ?? "mic",
    inputProfile: take.inputProfile ?? s.inputProfile ?? current.inputProfile,
    rate: typeof take.rate === "number" ? take.rate : typeof s.rate === "number" ? s.rate : current.rate,
    loop: {
      enabled: Boolean(loop?.enabled),
      start: typeof loop?.start === "number" ? loop.start : 0,
      end: typeof loop?.end === "number" ? loop.end : 0,
    },
  };
}

/**
 * Compute the song-time start offset for replaying a take.
 * Looped takes only keep audio from the last loop pass, so replay starts at `loop.start`.
 */
export function replayStartFromTake(take: TakeBundleData): number {
  if (typeof take.audio?.from === "number" && Number.isFinite(take.audio.from)) {
    return Math.max(0, take.audio.from);
  }
  const loop = take.loop ?? take.settings?.loop;
  if (
    loop?.enabled &&
    typeof loop.start === "number" &&
    loop.start > 0 &&
    typeof take.audio?.startSongTime === "number" &&
    take.audio.startSongTime >= loop.start - 0.5
  ) {
    return loop.start;
  }
  return 0;
}

/**
 * Compute when to start the recorded voice AudioBufferSourceNode on the AudioContext clock
 * (and how far into the buffer to seek if the recording started before `ctxCurrentTime`).
 */
export function computeReplayAudioTiming(
  ctxCurrentTime: number,
  startAt: number,
  offset: number,
  rate: number,
  recordingStartSongTime: number,
): { when: number; bufferOffset: number } {
  const targetCtxStart = startAt + (recordingStartSongTime - offset) / rate;
  if (targetCtxStart >= ctxCurrentTime) {
    return { when: targetCtxStart, bufferOffset: 0 };
  }
  return { when: ctxCurrentTime, bufferOffset: ctxCurrentTime - targetCtxStart };
}
