import { describe, expect, it, vi } from "vitest";
import { KaraokeSession } from "@/core/session";
import { DEFAULT_SETTINGS, type PitchReading, type Song, type SongEntry } from "@/core/types";
import { parseTakeFile, type TakeBundleData } from "@/core/take";

function makeSong(): Song {
  return {
    title: "Test Song",
    artist: "Test Artist",
    bpm: 120,
    gap: 0,
    beatSec: 0.5,
    audioFile: null,
    header: {},
    parts: [],
    duration: 20,
    notes: [
      { idx: 0, line: 0, t0: 1, t1: 3, midi: 60, text: "do", type: ":", weight: 1, free: false, rap: false, golden: false, start: 2, length: 4, pitch: 0, part: 0 },
      { idx: 1, line: 0, t0: 5, t1: 7, midi: 62, text: "re", type: ":", weight: 1, free: false, rap: false, golden: false, start: 10, length: 4, pitch: 2, part: 0 },
      { idx: 2, line: 0, t0: 9, t1: 11, midi: 64, text: "mi", type: ":", weight: 1, free: false, rap: false, golden: false, start: 18, length: 4, pitch: 4, part: 0 },
    ],
    lines: [],
  };
}

function makeEntry(): SongEntry {
  const song = makeSong();
  song.lines = [song.notes];
  return { id: "song-1", song, audioBuffer: null };
}

function makeSession() {
  const onFinish = vi.fn();
  const onPlayingChange = vi.fn();
  const onError = vi.fn();
  const session = new KaraokeSession({ onFinish, onPlayingChange, onError });
  session.loadSong(makeEntry());
  return { session, onFinish, onPlayingChange, onError };
}

function makeVoiceBuffer(duration: number): AudioBuffer {
  return { duration } as unknown as AudioBuffer;
}

describe("KaraokeSession take & replay fixes", () => {
  it("disables exportTake and marks onFinish as replaying after a replay", async () => {
    const { session, onFinish } = makeSession();
    const engine = session.engine;
    let isPlaying = false;
    vi.spyOn(engine, "playing", "get").mockImplementation(() => isPlaying);
    vi.spyOn(engine, "setInputProfile").mockResolvedValue();
    vi.spyOn(engine, "startReplayPlayback").mockImplementation(async () => {
      isPlaying = true;
    });
    vi.spyOn(engine, "stopPlayback").mockImplementation(() => {
      isPlaying = false;
    });

    const take: TakeBundleData = {
      version: 2,
      route: "/baseline",
      variants: [],
      rate: 1,
      loop: { enabled: false, start: 0, end: 0 },
      inputMode: "mic",
      inputProfile: "speakers",
      micDelay: 0.1,
      audio: { file: "voice.webm", mimeType: "audio/webm", startSongTime: -0.4 },
      song: { title: "Test Song", artist: "Test Artist", bpm: 120, gap: 0 },
      settings: { ...DEFAULT_SETTINGS },
      score: 50,
      notes: [],
      trail: [],
    };

    await session.startReplay(take, makeVoiceBuffer(5), true);
    // Simulate one frame so trail is non-empty.
    vi.spyOn(engine, "now").mockReturnValue(2);
    vi.spyOn(engine, "songTimeAt").mockReturnValue(2);
    vi.spyOn(engine, "drainPitchReadings").mockReturnValue([
      { time: 2, freq: 261.63, rms: 0.1, clarity: 0.9 } satisfies PitchReading,
    ]);
    session.tick();

    session.stop(true);
    expect(onFinish).toHaveBeenCalledWith(expect.any(Object), { replaying: true });
    expect(await session.exportTake()).toBeNull();
  });

  it("snapshots settings, latency, inputProfile, appliedInputSettings, and micName at take start", async () => {
    const { session } = makeSession();
    const engine = session.engine;
    let isPlaying = false;
    vi.spyOn(engine, "playing", "get").mockImplementation(() => isPlaying);
    vi.spyOn(engine, "useMic").mockResolvedValue();
    vi.spyOn(engine, "setInputProfile").mockResolvedValue();
    vi.spyOn(engine, "setMicrophoneDevice").mockResolvedValue();
    vi.spyOn(engine, "appliedInputSettings", "get").mockReturnValue({
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    });
    vi.spyOn(engine, "startPlayback").mockImplementation(async () => {
      isPlaying = true;
    });
    vi.spyOn(engine, "stopPlayback").mockImplementation(() => {
      isPlaying = false;
    });
    vi.spyOn(engine, "getRecordedTakeAudio").mockResolvedValue({
      blob: new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" }),
      mimeType: "audio/webm",
      startSongTime: -0.35,
    });

    session.setSettings({
      inputMode: "mic",
      inputProfile: "headphones",
      latency: 0.12,
      tol: 0.3,
      rate: 0.75,
    });
    await session.start({ micName: "USB Condenser" });

    vi.spyOn(engine, "now").mockReturnValue(2);
    vi.spyOn(engine, "songTimeAt").mockReturnValue(2);
    vi.spyOn(engine, "drainPitchReadings").mockReturnValue([
      { time: 2, freq: 261.63, rms: 0.1, clarity: 0.9 },
    ]);
    session.tick();
    session.stop(true);

    // Mutate settings and engine mic state after the take finished.
    vi.spyOn(engine, "appliedInputSettings", "get").mockReturnValue(null);
    session.setSettings({
      inputMode: "auto",
      inputProfile: "speakers",
      latency: 0.35,
      tol: 0.5,
      rate: 1,
    });

    const exported = await session.exportTake({ route: "/baseline", variants: [], micName: "Other Mic" });
    expect(exported).not.toBeNull();
    const parsed = parseTakeFile(exported!.filename, new Uint8Array(await exported!.blob.arrayBuffer()));
    expect(parsed.kind).toBe("bundle");
    if (parsed.kind === "bundle") {
      expect(parsed.data.micName).toBe("USB Condenser");
      expect(parsed.data.micDelay).toBe(0.12);
      expect(parsed.data.inputMode).toBe("mic");
      expect(parsed.data.inputProfile).toBe("headphones");
      expect(parsed.data.rate).toBe(0.75);
      expect(parsed.data.settings.tol).toBe(0.3);
      expect(parsed.data.appliedInputSettings).toEqual({
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      });
    }
  });

  it("reconnects mic after replay only when restored mode is mic and a mic stream exists", async () => {
    const { session } = makeSession();
    const engine = session.engine;
    vi.spyOn(engine, "setInputProfile").mockResolvedValue();
    const useMicSpy = vi.spyOn(engine, "useMic").mockResolvedValue();

    // Case 1: mic mode + hasMic === true -> reconnects without prompting
    const hasMicSpy = vi.spyOn(engine, "hasMic", "get").mockReturnValue(true);
    session.restoreSettingsAfterReplay({ ...DEFAULT_SETTINGS, inputMode: "mic", inputProfile: "speakers" });
    await Promise.resolve();
    expect(useMicSpy).toHaveBeenCalledTimes(1);

    // Case 2: mic mode + hasMic === false -> does not call useMic (no prompt)
    useMicSpy.mockClear();
    hasMicSpy.mockReturnValue(false);
    session.restoreSettingsAfterReplay({ ...DEFAULT_SETTINGS, inputMode: "mic", inputProfile: "speakers" });
    await Promise.resolve();
    expect(useMicSpy).not.toHaveBeenCalled();

    // Case 3: auto mode + hasMic === true -> does not call useMic
    useMicSpy.mockClear();
    hasMicSpy.mockReturnValue(true);
    session.restoreSettingsAfterReplay({ ...DEFAULT_SETTINGS, inputMode: "auto", inputProfile: "speakers" });
    await Promise.resolve();
    expect(useMicSpy).not.toHaveBeenCalled();
  });

  it("exports only the recorded pass for A-B loop takes and replays it without looping", async () => {
    const { session } = makeSession();
    const engine = session.engine;
    let isPlaying = false;
    let currentT = 0;
    const readings: PitchReading[] = [];

    vi.spyOn(engine, "playing", "get").mockImplementation(() => isPlaying);
    vi.spyOn(engine, "useMic").mockResolvedValue();
    vi.spyOn(engine, "startPlayback").mockImplementation(async () => {
      isPlaying = true;
    });
    vi.spyOn(engine, "restartPlayback").mockImplementation(async () => {
      isPlaying = true;
    });
    vi.spyOn(engine, "stopPlayback").mockImplementation(() => {
      isPlaying = false;
    });
    vi.spyOn(engine, "now").mockImplementation(() => currentT);
    vi.spyOn(engine, "songTimeAt").mockImplementation((t) => t);
    vi.spyOn(engine, "drainPitchReadings").mockImplementation(() => readings.splice(0));
    vi.spyOn(engine, "getRecordedTakeAudio").mockResolvedValue({
      blob: new Blob([new Uint8Array([9, 8, 7])], { type: "audio/webm" }),
      mimeType: "audio/webm",
      startSongTime: 4,
    });

    session.setSettings({
      inputMode: "mic",
      latency: 0,
      loop: { enabled: true, start: 4, end: 8 },
    });
    await session.start();

    // Pre-loop hit on note 0 (t=2, C4=261.63 Hz), then hit loop boundary at t=8.
    currentT = 2;
    readings.push({ time: 2, freq: 261.63, rms: 0.1, clarity: 0.9 });
    session.tick();

    currentT = 8;
    readings.push({ time: 8, freq: 293.66, rms: 0.1, clarity: 0.9 });
    session.tick();
    // Wait for restartPlayback microtask to clear restartingLoop.
    await Promise.resolve();

    // Second pass inside loop: hit note 1 (t=6, D4=293.66 Hz).
    currentT = 6;
    readings.push({ time: 6, freq: 293.66, rms: 0.1, clarity: 0.9 });
    session.tick();
    session.stop(true);

    const exported = await session.exportTake();
    expect(exported).not.toBeNull();
    const parsed = parseTakeFile(exported!.filename, new Uint8Array(await exported!.blob.arrayBuffer()));
    expect(parsed.kind).toBe("bundle");
    if (parsed.kind !== "bundle") return;

    // Bundle should only include trail and score from the recorded pass (t >= 4).
    const trailTimes = (parsed.data.trail as { t: number }[]).map((d) => d.t);
    expect(trailTimes.every((t) => t >= 4)).toBe(true);
    expect(parsed.data.audio?.from).toBe(4);
    // Note 0 (t=1..3) is excluded so only note 1 (out of 3 notes) has 100% -> 33.33%.
    expect(parsed.data.score).toBeCloseTo(100 / 3, 2);

    // Replaying the bundle starts at from=4 and stops after the recorded buffer ends without looping.
    const startReplaySpy = vi.spyOn(engine, "startReplayPlayback").mockImplementation(async () => {
      isPlaying = true;
    });
    const restartReplaySpy = vi.spyOn(engine, "restartReplayPlayback").mockResolvedValue();
    vi.spyOn(engine, "setInputProfile").mockResolvedValue();

    await session.startReplay(parsed.data, makeVoiceBuffer(4), true);
    expect(startReplaySpy).toHaveBeenCalledWith(
      expect.any(Object),
      null,
      expect.any(Object),
      expect.objectContaining({ from: 4 }),
    );

    currentT = 6;
    readings.push({ time: 6, freq: 293.66, rms: 0.1, clarity: 0.9 });
    session.tick();

    // Crossing loop.end (8) during replay must NOT trigger restartReplayPlayback, and stops once past replayEndSongTime (8) + 0.3.
    currentT = 8.4;
    readings.push({ time: 8.4, freq: null, rms: 0, clarity: 0 });
    session.tick();
    expect(restartReplaySpy).not.toHaveBeenCalled();
    expect(isPlaying).toBe(false);
  });
});
