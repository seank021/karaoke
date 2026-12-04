import { afterEach, describe, expect, it, vi } from "vitest";

import {
  appliedInputSettings,
  AudioEngine,
  inputSettingsDiffer,
  requestedInputSettings,
  shouldTrackNoiseFloor,
} from "@/core/engine";

class FakeAudioNode {
  connect(): this {
    return this;
  }

  disconnect(): void {}
}

class FakeTrack {
  stopped = false;

  constructor(private settings: MediaTrackSettings) {}

  addEventListener(): void {}
  removeEventListener(): void {}
  getSettings(): MediaTrackSettings {
    return this.settings;
  }
  stop(): void {
    this.stopped = true;
  }
}

function fakeStream(track: FakeTrack): MediaStream {
  return {
    getAudioTracks: () => [track],
    getTracks: () => [track],
  } as unknown as MediaStream;
}

class FakeAudioContext {
  state = "running";
  sampleRate = 48_000;
  currentTime = 0;
  destination = new FakeAudioNode();

  createAnalyser() {
    return Object.assign(new FakeAudioNode(), {
      fftSize: 0,
      getFloatTimeDomainData: () => {},
    });
  }

  createBiquadFilter() {
    return Object.assign(new FakeAudioNode(), {
      type: "highpass",
      frequency: { value: 0 },
      Q: { value: 0 },
    });
  }

  createGain() {
    return Object.assign(new FakeAudioNode(), { gain: { value: 0 } });
  }

  createMediaStreamSource() {
    return new FakeAudioNode();
  }

  resume(): Promise<void> {
    return Promise.resolve();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("microphone input profiles", () => {
  it("uses the existing processing for speakers and disables all processing for headphones", () => {
    expect(requestedInputSettings("speakers")).toEqual({
      echoCancellation: true,
      noiseSuppression: false,
      autoGainControl: true,
    });
    expect(requestedInputSettings("headphones")).toEqual({
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    });
    expect(requestedInputSettings("speakers", true)).toEqual(
      requestedInputSettings("headphones"),
    );
  });

  it("ignores unavailable applied settings when checking browser support", () => {
    const requested = requestedInputSettings("headphones");
    const applied = appliedInputSettings({
      echoCancellation: false,
      autoGainControl: undefined,
    });

    expect(applied).toEqual({ echoCancellation: false });
    expect(inputSettingsDiffer(requested, applied)).toBe(false);
    expect(inputSettingsDiffer(requested, { echoCancellation: true })).toBe(true);
  });

  it("does not teach the headphone noise tracker that a quiet clear note is noise", () => {
    const quietNote = { freq: 220, clarity: 0.95, rms: 0.004 };

    expect(shouldTrackNoiseFloor(quietNote, "headphones")).toBe(false);
    expect(shouldTrackNoiseFloor(quietNote, "speakers")).toBe(true);
    expect(shouldTrackNoiseFloor({ ...quietNote, freq: null }, "headphones")).toBe(true);
  });

  it("learns a steady pitched hum during noise-floor warm-up", () => {
    const engine = new AudioEngine();
    engine["inputProfile"] = "headphones";
    engine["floorWarmUntil"] = performance.now() + 1200;

    engine["trackNoiseFloor"]({ freq: 220, clarity: 0.95, rms: 0.004 });

    expect(engine.noiseFloor).toBeCloseTo(0.0033);
  });

  it("warns when a defined applied setting differs from the request", async () => {
    vi.stubGlobal("AudioContext", FakeAudioContext);
    const track = new FakeTrack({
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: true,
    });
    vi.stubGlobal("navigator", {
      mediaDevices: { getUserMedia: vi.fn(async () => fakeStream(track)) },
    });
    const onMicrophoneSettingsMismatch = vi.fn();
    const engine = new AudioEngine({ onMicrophoneSettingsMismatch });

    await engine.useMic();

    expect(onMicrophoneSettingsMismatch).toHaveBeenCalledOnce();
    expect(engine.appliedInputSettings).toEqual({
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: true,
    });
  });

  it("reports when a mic test has started with running audio", async () => {
    vi.stubGlobal("AudioContext", FakeAudioContext);
    const track = new FakeTrack({});
    vi.stubGlobal("navigator", {
      mediaDevices: { getUserMedia: vi.fn(async () => fakeStream(track)) },
    });
    const onStarted = vi.fn();
    const signal = AbortSignal.abort();
    const engine = new AudioEngine();

    await engine.testMic({ signal, onStarted, onFrame: vi.fn() });

    expect(onStarted).toHaveBeenCalledOnce();
  });

  it("discards a pending stream acquired for the previous profile", async () => {
    vi.stubGlobal("AudioContext", FakeAudioContext);
    const pending: Array<(stream: MediaStream) => void> = [];
    const getUserMedia = vi.fn(
      (constraints: MediaStreamConstraints) => {
        void constraints;
        return new Promise<MediaStream>((resolve) => pending.push(resolve));
      },
    );
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });

    const engine = new AudioEngine();
    const initial = engine.useMic();
    await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(1));

    const changed = engine.setInputProfile("headphones");
    const oldTrack = new FakeTrack(requestedInputSettings("speakers"));
    pending.shift()!(fakeStream(oldTrack));
    await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));

    const newTrack = new FakeTrack(requestedInputSettings("headphones"));
    pending.shift()!(fakeStream(newTrack));
    await Promise.all([initial, changed]);

    expect(oldTrack.stopped).toBe(true);
    expect(newTrack.stopped).toBe(false);
    expect(getUserMedia.mock.calls[0][0]).toEqual({
      audio: {
        echoCancellation: true,
        noiseSuppression: false,
        autoGainControl: true,
      },
    });
    expect(getUserMedia.mock.calls[1][0]).toEqual({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    expect(engine.appliedInputSettings).toEqual(requestedInputSettings("headphones"));
  });
});
