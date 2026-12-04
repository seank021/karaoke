import { describe, expect, it } from "vitest";
import {
  audioFilenameForMimeType,
  computeReplayAudioTiming,
  matchesTakeSong,
  parseTakeFile,
  pickRecordingMimeType,
  replaySettingsFromTake,
  replayStartFromTake,
  TAKE_AUDIO_BITRATE,
  type TakeBundleData,
} from "@/core/take";
import { DEFAULT_SETTINGS } from "@/core/types";
import { createZip } from "@/core/zip";

function sampleTake(overrides: Partial<TakeBundleData> = {}): TakeBundleData {
  return {
    version: 2,
    route: "/baseline",
    variants: [],
    rate: 0.75,
    loop: { enabled: true, start: 4, end: 12 },
    inputMode: "mic",
    inputProfile: "headphones",
    micDelay: 0.145,
    micName: "USB Mic",
    audio: {
      file: "voice.webm",
      mimeType: "audio/webm;codecs=opus",
      startSongTime: -0.35,
    },
    song: { title: "Twinkle Twinkle", artist: "Traditional", bpm: 100, gap: 0 },
    settings: {
      tol: 0.35,
      fold: false,
      latency: 0.145,
      guideVol: 0.2,
      musicVol: 0.9,
      inputMode: "mic",
      inputProfile: "headphones",
      rate: 0.75,
      loop: { enabled: true, start: 4, end: 12 },
    },
    score: 91.5,
    notes: [],
    trail: [],
    ...overrides,
  };
}

describe("take", () => {
  it("keeps 4 minutes of audio well under 5 MB", () => {
    const fourMinutesBytes = (240 * TAKE_AUDIO_BITRATE) / 8;
    expect(fourMinutesBytes).toBeLessThan(5 * 1024 * 1024);
  });

  it("picks webm or Safari mp4 mimeType and corresponding filename", () => {
    expect(pickRecordingMimeType((m) => m === "audio/webm;codecs=opus")).toBe("audio/webm;codecs=opus");
    expect(pickRecordingMimeType((m) => m === "audio/mp4")).toBe("audio/mp4");
    expect(pickRecordingMimeType(() => false)).toBeUndefined();

    expect(audioFilenameForMimeType("audio/webm;codecs=opus")).toBe("voice.webm");
    expect(audioFilenameForMimeType("audio/mp4;codecs=mp4a.40.2")).toBe("voice.mp4");
    expect(audioFilenameForMimeType(undefined)).toBe("voice.webm");
  });

  it("parses valid take zip bundles and rejects legacy json or audio-less zips", () => {
    const legacy = new TextEncoder().encode(JSON.stringify({ score: 80, trail: [] }));
    expect(parseTakeFile("old-take.json", legacy)).toEqual({
      kind: "no-audio",
      reason: "legacy-json",
    });

    const data = sampleTake();
    const audioBytes = new Uint8Array([1, 2, 3, 4]);
    const zip = createZip([
      { name: "take.json", data: new TextEncoder().encode(JSON.stringify(data)) },
      { name: "voice.webm", data: audioBytes },
    ]);
    const parsed = parseTakeFile("take.zip", zip);
    expect(parsed.kind).toBe("bundle");
    if (parsed.kind === "bundle") {
      expect(parsed.data.version).toBe(2);
      expect(parsed.audioFile).toBe("voice.webm");
      expect(parsed.audioBytes).toEqual(audioBytes);
    }

    const noAudioZip = createZip([
      { name: "take.json", data: new TextEncoder().encode(JSON.stringify(sampleTake({ audio: undefined }))) },
    ]);
    expect(parseTakeFile("demo.zip", noAudioZip)).toEqual({
      kind: "no-audio",
      reason: "missing-audio",
    });
  });

  it("matches loaded songs by title and artist", () => {
    expect(
      matchesTakeSong(
        { title: "  Twinkle   Twinkle ", artist: "traditional" },
        { title: "Twinkle Twinkle", artist: "Traditional" },
      ),
    ).toBe(true);
    expect(
      matchesTakeSong(
        { title: "Other Song", artist: "Traditional" },
        { title: "Twinkle Twinkle", artist: "Traditional" },
      ),
    ).toBe(false);
    expect(
      matchesTakeSong(
        { title: "Twinkle Twinkle", artist: "Artist B" },
        { title: "Twinkle Twinkle", artist: "Artist A" },
      ),
    ).toBe(false);
  });

  it("restores scoring-affecting settings without overwriting user mix volumes", () => {
    const current = { ...DEFAULT_SETTINGS, guideVol: 0.12, musicVol: 0.77 };
    const restored = replaySettingsFromTake(sampleTake(), current);
    expect(restored).toEqual({
      tol: 0.35,
      fold: false,
      latency: 0.145,
      guideVol: 0.12,
      musicVol: 0.77,
      inputMode: "mic",
      inputProfile: "headphones",
      rate: 0.75,
      loop: { enabled: true, start: 4, end: 12 },
    });
  });

  it("aligns replay audio start to the audio clock", () => {
    // Lead-in 0.4s, recording started at song time -0.38s (0.02s after ctxCurrentTime)
    expect(computeReplayAudioTiming(10.0, 10.4, 0, 1, -0.38)).toEqual({
      when: expect.closeTo(10.02, 8),
      bufferOffset: 0,
    });
    // Recording started earlier than ctxCurrentTime -> seeks into buffer
    expect(computeReplayAudioTiming(10.0, 10.4, 0, 1, -0.5)).toEqual({
      when: 10.0,
      bufferOffset: expect.closeTo(0.1, 8),
    });
    // Loop restart at offset 4s with rate 0.5x
    expect(computeReplayAudioTiming(20.0, 20.02, 4, 0.5, -0.38)).toEqual({
      when: 20.0,
      bufferOffset: expect.closeTo(8.74, 8),
    });
  });

  it("derives replay start time for normal and looped takes", () => {
    expect(replayStartFromTake(sampleTake({ audio: { file: "voice.webm", mimeType: "audio/webm", startSongTime: -0.35, from: 6 } }))).toBe(6);
    expect(replayStartFromTake(sampleTake({ loop: { enabled: true, start: 4, end: 12 }, audio: { file: "voice.webm", mimeType: "audio/webm", startSongTime: 3.98 } }))).toBe(4);
    expect(replayStartFromTake(sampleTake({ loop: { enabled: true, start: 4, end: 12 }, audio: { file: "voice.webm", mimeType: "audio/webm", startSongTime: -0.35 } }))).toBe(0);
    expect(replayStartFromTake(sampleTake({ loop: { enabled: false, start: 4, end: 12 }, audio: { file: "voice.webm", mimeType: "audio/webm", startSongTime: -0.35 } }))).toBe(0);
  });
});
