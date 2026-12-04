import { isVoiced, midiToHz } from "@/core/pitch";
import {
  calibrateMicDelay,
  type CalibrationOptions,
} from "@/core/calibration";
import type {
  InputMode,
  InputProfile,
  PitchReading,
  PitchResult,
  RecordedTakeAudio,
  Song,
} from "@/core/types";
import { SimpleFilter, SoundTouch, WebAudioBufferSource } from "soundtouchjs";
import { elapsedToSongTime, songToBufferTime, songToContextTime } from "@/core/loop";
import {
  computeReplayAudioTiming,
  pickRecordingMimeType,
  TAKE_AUDIO_BITRATE,
} from "@/core/take";
import {
  DEFAULT_MIC_DEVICE_ID,
  isMissingMicrophoneError,
  normalizeMicrophoneDeviceId,
} from "@/core/microphone";
import { estimateLatencySeconds } from "@/core/latency";
import { t } from "@/lib/copy";

const stretchedBuffers = new WeakMap<AudioBuffer, Map<number, Promise<AudioBuffer>>>();
const INPUT_SETTING_KEYS = [
  "echoCancellation",
  "noiseSuppression",
  "autoGainControl",
] as const;

export type AppliedInputSettings = Partial<
  Record<(typeof INPUT_SETTING_KEYS)[number], boolean>
>;

export function requestedInputSettings(
  profile: InputProfile,
  raw = false,
): Required<AppliedInputSettings> {
  if (raw || profile === "headphones") {
    return {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    };
  }
  return {
    echoCancellation: true,
    noiseSuppression: false,
    autoGainControl: true,
  };
}

export function appliedInputSettings(settings: MediaTrackSettings): AppliedInputSettings {
  const applied: AppliedInputSettings = {};
  for (const key of INPUT_SETTING_KEYS) {
    const value = settings[key];
    if (value !== undefined) applied[key] = value;
  }
  return applied;
}

export function inputSettingsDiffer(
  requested: Required<AppliedInputSettings>,
  applied: AppliedInputSettings,
): boolean {
  return INPUT_SETTING_KEYS.some(
    (key) => applied[key] !== undefined && applied[key] !== requested[key],
  );
}

export function shouldTrackNoiseFloor(
  result: PitchResult,
  profile: InputProfile,
): boolean {
  return profile === "speakers" ||
    result.freq == null ||
    result.clarity <= 0.8 ||
    result.rms <= 0.003;
}

/** Retention after `seconds`, matching a per-frame coefficient at 60 Hz. */
export function frameRetention(retention: number, seconds: number): number {
  return Math.pow(retention, Math.max(0, seconds) * 60);
}

export interface MicTestOptions {
  signal?: AbortSignal;
  /** Called after the audio context and microphone are both running. */
  onStarted?(): void;
  /** Called ~25x/s with the live input loudness (RMS) and detected pitch. */
  onFrame(frame: { rms: number; freq: number | null; voiced: boolean }): void;
}

export interface AudioEngineCallbacks {
  onMicrophoneConnected?(): void;
  onMicrophoneDisconnected?(): void;
  onMicrophoneDeviceFallback?(): void;
  onMicrophoneSettingsMismatch?(): void;
}

/** Web Audio wrapper: playback of backing + guide tone, mic / demo-singer input, pitch sampling. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private hpf: BiquadFilterNode | null = null;
  private pitchWorker: Worker | null = null;
  private pitchWorklet: AudioWorkletNode | null = null;
  private pitchSetup: Promise<void> | null = null;
  private pitchGeneration = 0;
  private pitchReadings: PitchReading[] = [];
  private latestPitch: PitchReading | null = null;
  private playbackTimelines: {
    observedFrom: number;
    startAt: number;
    offset: number;
    rate: number;
  }[] = [];
  private _noiseFloor = 0.003;
  private floorAt = 0;
  private floorWarmUntil = 0;
  private guideGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private replayGain: GainNode | null = null;
  private replayActive = false;
  private takeRecorder: MediaRecorder | null = null;
  private takeRecordingPromise: Promise<RecordedTakeAudio | null> | null = null;
  private takeRecording: RecordedTakeAudio | null = null;
  private takeRecordingCancelled = false;
  private inputNode: AudioNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micTrack: MediaStreamTrack | null = null;
  private micAcquisition: Promise<void> | null = null;
  private micRevision = 0;
  private microphoneDeviceId = DEFAULT_MIC_DEVICE_ID;
  private inputProfile: InputProfile = "speakers";
  private _appliedInputSettings: AppliedInputSettings | null = null;
  private autoNodes: AudioScheduledSourceNode[] = [];
  private scheduled: AudioScheduledSourceNode[] = [];
  private startAt = 0;
  private offset = 0;
  private rate = 1;
  private pausedT = 0;
  private _playing = false;
  private vols = { guide: 0.5, music: 0.8 };

  constructor(private callbacks: AudioEngineCallbacks = {}) {}

  get playing(): boolean {
    return this._playing;
  }
  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }
  get hasInput(): boolean {
    return this.inputNode != null;
  }
  /** Running estimate of the steady background level (RMS) at the mic. */
  get noiseFloor(): number {
    return this._noiseFloor;
  }
  get hasMic(): boolean {
    return this.micStream != null;
  }

  /** Best current browser estimate of the complete output + input audio path. */
  get estimatedLatency(): number {
    const ctx = this.ensureCtx();
    return estimateLatencySeconds({
      outputLatency: ctx.outputLatency,
      baseLatency: ctx.baseLatency,
      inputLatency: (this.micTrack?.getSettings() as
        | (MediaTrackSettings & { latency?: number })
        | undefined)?.latency,
    });
  }

  /** Non-default output selected on browsers that expose AudioContext.sinkId. */
  get outputSinkId(): string | undefined {
    return (this.ctx as (AudioContext & { sinkId?: string }) | null)?.sinkId;
  }

  get selectedMicrophoneDeviceId(): string {
    return this.microphoneDeviceId;
  }

  get appliedInputSettings(): AppliedInputSettings | null {
    return this._appliedInputSettings ? { ...this._appliedInputSettings } : null;
  }

  private ensureCtx(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext({ latencyHint: "interactive" });
    this.ctx = ctx;
    // Cut AC / fan / mains rumble below the singing range before pitch analysis.
    this.hpf = ctx.createBiquadFilter();
    this.hpf.type = "highpass";
    this.hpf.frequency.value = 75;
    this.hpf.Q.value = 0.707;
    this.guideGain = ctx.createGain();
    this.guideGain.gain.value = this.vols.guide;
    this.guideGain.connect(ctx.destination);
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.vols.music;
    this.musicGain.connect(ctx.destination);
    this.replayGain = ctx.createGain();
    this.replayGain.gain.value = 1;
    this.replayGain.connect(ctx.destination);
    return ctx;
  }

  private ensurePitchPipeline(ctx = this.ensureCtx()): Promise<void> {
    if (this.pitchSetup) return this.pitchSetup;
    if (!ctx.audioWorklet || typeof Worker === "undefined") {
      this.pitchSetup = Promise.resolve();
      return this.pitchSetup;
    }
    const setup = (async () => {
      const worker = new Worker(new URL("./pitch-worker.ts", import.meta.url), {
        type: "module",
      });
      this.pitchWorker = worker;
      const ready = new Promise<void>((resolve, reject) => {
        worker.onmessage = (event: MessageEvent<unknown>) => {
          const message = event.data as {
            type?: string;
            generation?: number;
            readings?: PitchReading[];
          };
          if (message.type === "ready") {
            resolve();
            return;
          }
          if (
            message.type !== "readings" ||
            message.generation !== this.pitchGeneration ||
            !this.inputNode ||
            !message.readings
          ) return;
          for (const reading of message.readings) {
            this.trackNoiseFloor(reading, reading.time);
            const tracked = { ...reading, noiseFloor: this._noiseFloor };
            this.pitchReadings.push(tracked);
            this.latestPitch = tracked;
          }
        };
        worker.onerror = () => reject(new Error(t("pitchProcessorFailed", "long")));
      });
      await Promise.all([
        ready,
        ctx.audioWorklet.addModule("/pitch-capture-worklet.js"),
      ]);
      if (ctx !== this.ctx) {
        worker.terminate();
        return;
      }
      const worklet = new AudioWorkletNode(ctx, "pitch-capture", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
      this.pitchWorklet = worklet;
      const silence = ctx.createGain();
      silence.gain.value = 0;
      this.hpf?.connect(worklet);
      worklet.connect(silence).connect(ctx.destination);
      const audioChannel = new MessageChannel();
      worklet.port.postMessage(
        { type: "connect", port: audioChannel.port1 },
        [audioChannel.port1],
      );
      worker.postMessage(
        { type: "connect", port: audioChannel.port2 },
        [audioChannel.port2],
      );
      this.resetPitchAnalysis();
    })().catch((error) => {
      this.pitchWorker?.terminate();
      this.pitchWorker = null;
      this.pitchWorklet?.disconnect();
      this.pitchWorklet = null;
      if (this.pitchSetup === setup) this.pitchSetup = null;
      throw error;
    });
    this.pitchSetup = setup;
    return setup;
  }

  private resetPitchAnalysis(): void {
    this.pitchGeneration++;
    this.pitchReadings = [];
    this.latestPitch = null;
    this.floorAt = 0;
    const reset = { type: "reset", generation: this.pitchGeneration };
    this.pitchWorker?.postMessage(reset);
    this.pitchWorklet?.port.postMessage(reset);
  }

  private async resumeContext(ctx = this.ensureCtx()): Promise<void> {
    const state = ctx.state as string;
    if (state === "suspended" || state === "interrupted") await ctx.resume();
  }

  setVolumes(guide: number, music: number): void {
    this.vols = { guide, music };
    if (this.guideGain) this.guideGain.gain.value = guide;
    if (this.musicGain) this.musicGain.gain.value = music;
  }

  async decodeAudio(data: ArrayBuffer): Promise<AudioBuffer> {
    return this.ensureCtx().decodeAudioData(data);
  }

  /** Prepare tempo-only stretching off the playback path; results are cached per buffer and rate. */
  async stretchBuffer(buffer: AudioBuffer, rate: number): Promise<AudioBuffer> {
    if (rate === 1) return buffer;
    let byRate = stretchedBuffers.get(buffer);
    if (!byRate) {
      byRate = new Map();
      stretchedBuffers.set(buffer, byRate);
    }
    const cached = byRate.get(rate);
    if (cached) return cached;
    const task = Promise.resolve().then(() => {
      const ctx = this.ensureCtx();
      const touch = new SoundTouch();
      touch.tempo = rate;
      const filter = new SimpleFilter(new WebAudioBufferSource(buffer), touch);
      const wanted = Math.ceil(buffer.length / rate);
      const interleaved = new Float32Array(wanted * 2);
      const chunkSize = 4096;
      let produced = 0;
      while (produced < wanted) {
        const frames = Math.min(chunkSize, wanted - produced);
        const chunk = new Float32Array(frames * 2);
        const extracted = filter.extract(chunk, frames);
        if (!extracted) break;
        interleaved.set(chunk.subarray(0, extracted * 2), produced * 2);
        produced += extracted;
      }
      const output = ctx.createBuffer(buffer.numberOfChannels, produced, buffer.sampleRate);
      const left = output.getChannelData(0);
      const right = buffer.numberOfChannels > 1 ? output.getChannelData(1) : null;
      for (let i = 0; i < produced; i++) {
        left[i] = interleaved[i * 2];
        if (right) right[i] = interleaved[i * 2 + 1];
      }
      return output;
    });
    byRate.set(rate, task);
    try {
      return await task;
    } catch (error) {
      byRate.delete(rate);
      throw error;
    }
  }

  private microphoneConstraints(
    raw: boolean,
    deviceId: string,
    profile: InputProfile,
  ): MediaTrackConstraints {
    return {
      ...(deviceId === DEFAULT_MIC_DEVICE_ID
        ? {}
        : { deviceId: { exact: deviceId } }),
      ...requestedInputSettings(profile, raw),
    };
  }

  private async acquireMicrophone(
    raw: boolean,
    deviceId = this.microphoneDeviceId,
    profile = this.inputProfile,
  ): Promise<{ stream: MediaStream; deviceId: string }> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new DOMException("Microphone access is unavailable", "NotSupportedError");
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: this.microphoneConstraints(raw, deviceId, profile),
      });
      return { stream, deviceId };
    } catch (error) {
      if (
        deviceId === DEFAULT_MIC_DEVICE_ID ||
        !isMissingMicrophoneError(error) ||
        this.microphoneDeviceId !== deviceId ||
        this.inputProfile !== profile
      ) {
        throw error;
      }
      this.microphoneDeviceId = DEFAULT_MIC_DEVICE_ID;
      this.callbacks.onMicrophoneDeviceFallback?.();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: this.microphoneConstraints(raw, DEFAULT_MIC_DEVICE_ID, profile),
      });
      return { stream, deviceId: DEFAULT_MIC_DEVICE_ID };
    }
  }

  private startMicrophoneAcquisition(ctx: AudioContext): Promise<void> {
    if (this.micAcquisition) return this.micAcquisition;
    const requestedDeviceId = this.microphoneDeviceId;
    const requestedProfile = this.inputProfile;
    const revision = this.micRevision;
    const acquisition = (async () => {
      let acquired: { stream: MediaStream; deviceId: string };
      try {
        acquired = await this.acquireMicrophone(false, requestedDeviceId, requestedProfile);
      } catch (error) {
        if (
          revision !== this.micRevision ||
          requestedDeviceId !== this.microphoneDeviceId ||
          requestedProfile !== this.inputProfile
        ) return;
        throw error;
      }

      const { stream, deviceId } = acquired;
      if (
        revision !== this.micRevision ||
        deviceId !== this.microphoneDeviceId ||
        requestedProfile !== this.inputProfile
      ) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const track = stream.getAudioTracks()[0] ?? null;
      if (!track) {
        stream.getTracks().forEach((candidate) => candidate.stop());
        throw new DOMException("No microphone track", "NotFoundError");
      }
      const applied = appliedInputSettings(track.getSettings());
      this._appliedInputSettings = applied;
      if (inputSettingsDiffer(requestedInputSettings(requestedProfile), applied)) {
        this.callbacks.onMicrophoneSettingsMismatch?.();
      }
      this.micStream = stream;
      this.micTrack = track;
      track.addEventListener("ended", this.handleMicrophoneEnded);
      this.micSource = ctx.createMediaStreamSource(stream);
      this.callbacks.onMicrophoneConnected?.();
    })().finally(() => {
      if (this.micAcquisition === acquisition) this.micAcquisition = null;
    });
    this.micAcquisition = acquisition;
    return acquisition;
  }

  /** Connect the selected microphone as the pitch source. */
  async useMic(): Promise<void> {
    const ctx = this.ensureCtx();
    await this.resumeContext(ctx);
    await this.ensurePitchPipeline(ctx);
    while (!this.micStream) {
      // AEC keeps the backing track out of the mic; AGC lifts the singer back up.
      await this.startMicrophoneAcquisition(ctx);
    }
    // Reuse the live source so re-calls (dialogs, song stop) don't restart noise warm-up.
    if (this.micSource && this.inputNode === this.micSource) return;
    this.setInput(this.micSource);
  }

  /** Change the preference, reconnecting immediately when a mic is already live. */
  async setMicrophoneDevice(deviceId: string, reconnect = true): Promise<void> {
    const next = normalizeMicrophoneDeviceId(deviceId);
    if (next === this.microphoneDeviceId) return;
    const shouldReconnect = this.micStream !== null || this.micAcquisition !== null;
    this.microphoneDeviceId = next;
    this.releaseMic();
    if (reconnect && shouldReconnect) await this.useMic();
  }

  /** Change input processing, reconnecting immediately when a mic is already live. */
  async setInputProfile(profile: InputProfile, reconnect = true): Promise<void> {
    if (profile === this.inputProfile) return;
    const shouldReconnect = this.micStream !== null || this.micAcquisition !== null;
    this.inputProfile = profile;
    this.releaseMic();
    if (reconnect && shouldReconnect) await this.useMic();
  }

  private handleMicrophoneEnded = (): void => {
    if (!this.micStream) return;
    this.releaseMic();
    this.microphoneDeviceId = DEFAULT_MIC_DEVICE_ID;
    this.callbacks.onMicrophoneDisconnected?.();
  };

  /** Stop and forget the mic stream (it is re-acquired with processing by useMic()). */
  private releaseMic(): void {
    this.micRevision++;
    if (this.inputNode && this.inputNode === this.micSource) this.setInput(null);
    this.micTrack?.removeEventListener("ended", this.handleMicrophoneEnded);
    this.micStream?.getTracks().forEach((track) => track.stop());
    this.micStream = null;
    this.micSource = null;
    this.micTrack = null;
    this._appliedInputSettings = null;
  }

  /**
   * Measure the mic delay. "loopback" uses a raw stream (no echo cancellation, which would
   * erase the beeps) and listens to the app's own beeps through the speakers; "clap" listens
   * to the normal processed mic while the user claps along.
   */
  async calibrate(options: CalibrationOptions): Promise<number | null> {
    const ctx = this.ensureCtx();
    await this.resumeContext(ctx);
    if (options.mode !== "loopback") {
      await this.useMic();
      if (!this.inputNode) return null;
      return calibrateMicDelay(ctx, this.inputNode, options);
    }
    // Chrome can share one device's processing across streams, so start from a clean slate.
    this.releaseMic();
    const { stream: raw } = await this.acquireMicrophone(true);
    try {
      return await calibrateMicDelay(ctx, ctx.createMediaStreamSource(raw), options);
    } finally {
      raw.getTracks().forEach((track) => track.stop());
      await this.useMic();
    }
  }

  /** Stream live level + pitch from the mic until the signal aborts. */
  async testMic({ signal, onStarted, onFrame }: MicTestOptions): Promise<void> {
    const ctx = this.ensureCtx();
    await this.resumeContext(ctx);
    await this.useMic();
    onStarted?.();
    await new Promise<void>((resolve) => {
      const timer = setInterval(() => {
        const r = this.readPitch();
        if (r) {
          onFrame({
            rms: r.rms,
            freq: r.freq,
            voiced: isVoiced(r, this._noiseFloor),
          });
        }
      }, 40);
      const done = () => {
        clearInterval(timer);
        resolve();
      };
      if (signal?.aborted) done();
      else signal?.addEventListener("abort", done, { once: true });
    });
  }

  /** Record the mic (with the same processing as singing) for a few seconds. */
  async recordMic(seconds: number, signal?: AbortSignal): Promise<Blob> {
    await this.resumeContext();
    await this.useMic();
    const stream = this.micStream;
    if (!stream) throw new Error("microphone not available");
    return new Promise<Blob>((resolve, reject) => {
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onerror = () => reject(new Error("recording failed"));
      recorder.onstop = () => {
        clearTimeout(timer);
        if (signal?.aborted) reject(new DOMException("Recording cancelled", "AbortError"));
        else resolve(new Blob(chunks, { type: recorder.mimeType }));
      };
      const timer = setTimeout(() => recorder.state !== "inactive" && recorder.stop(), seconds * 1000);
      signal?.addEventListener(
        "abort",
        () => recorder.state !== "inactive" && recorder.stop(),
        { once: true },
      );
      recorder.start();
    });
  }

  setInput(node: AudioNode | null): void {
    if (this.inputNode && this.hpf) {
      try {
        this.inputNode.disconnect(this.hpf);
      } catch {
        /* already disconnected */
      }
    }
    this.inputNode = node;
    if (node && this.hpf) {
      node.connect(this.hpf);
      // Treat the first moments of a new input as ambient noise so the floor locks on fast.
      this.floorWarmUntil = (this.ctx?.currentTime ?? 0) + 1.2;
    }
    this.resetPitchAnalysis();
  }

  /** Synthetic singer: follows the chart one octave down with scoops, vibrato and wrong notes. */
  private scheduleAutoSinger(song: Song, at: number, offset: number, rate: number): void {
    const ctx = this.ensureCtx();
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1800;
    const amp = ctx.createGain();
    amp.gain.value = 0;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.5;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 25; // cents
    lfo.connect(lfoDepth).connect(osc.detune);
    osc.connect(lp).connect(amp);
    this.setInput(amp);

    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const n of song.notes) {
      if (n.free || n.t0 < offset) continue;
      const r = rnd();
      if (r < 0.05) continue; // skipped note
      const err = r < 0.2 ? 1.1 : r < 0.35 ? -1.1 : (rnd() - 0.5) * 0.4;
      const target = n.midi - 12 + err;
      const t0 = songToContextTime(n.t0, at, offset, rate);
      const t1 = songToContextTime(n.t1, at, offset, rate);
      osc.frequency.setValueAtTime(midiToHz(target - 0.8), t0);
      osc.frequency.exponentialRampToValueAtTime(midiToHz(target), t0 + 0.09);
      amp.gain.setValueAtTime(0, t0);
      amp.gain.linearRampToValueAtTime(0.6, t0 + 0.03);
      amp.gain.setValueAtTime(0.6, Math.max(t0 + 0.03, t1 - 0.03));
      amp.gain.linearRampToValueAtTime(0, t1);
    }
    osc.start(at);
    lfo.start(at);
    this.autoNodes = [osc, lfo];
  }

  private scheduleGuide(song: Song, at: number, offset: number, rate: number): void {
    const ctx = this.ensureCtx();
    for (const n of song.notes) {
      if (n.free || n.t0 < offset) continue;
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = midiToHz(n.midi);
      const e = ctx.createGain();
      const t0 = songToContextTime(n.t0, at, offset, rate);
      const t1 = songToContextTime(n.t1, at, offset, rate);
      e.gain.setValueAtTime(0, t0);
      e.gain.linearRampToValueAtTime(0.35, t0 + 0.015);
      e.gain.setValueAtTime(0.35, Math.max(t0 + 0.015, t1 - 0.04));
      e.gain.linearRampToValueAtTime(0, t1);
      o.connect(e).connect(this.guideGain!);
      o.start(t0);
      o.stop(t1 + 0.05);
      this.scheduled.push(o);
    }
  }

  /** Song time in seconds (negative during the count-in). */
  now(): number {
    return this._playing && this.ctx
      ? elapsedToSongTime(this.ctx.currentTime - this.startAt, this.rate, this.offset)
      : this.pausedT;
  }

  /** Park the playhead (before the first note) while idle. */
  setIdleTime(t: number): void {
    this.pausedT = t;
  }

  private startTakeRecording(ctx: AudioContext): void {
    const stream = this.micStream;
    if (!stream || typeof MediaRecorder === "undefined") return;
    const mimeType = pickRecordingMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: TAKE_AUDIO_BITRATE,
      });
    } catch {
      recorder = new MediaRecorder(stream);
    }

    const chunks: Blob[] = [];
    let startSongTime = this.songTimeAt(ctx.currentTime);
    this.takeRecordingCancelled = false;
    this.takeRecording = null;
    this.takeRecorder = recorder;

    recorder.onstart = () => {
      startSongTime = this.songTimeAt(ctx.currentTime);
    };
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    this.takeRecordingPromise = new Promise<RecordedTakeAudio | null>((resolve) => {
      const finish = (cancelled: boolean) => {
        if (this.takeRecorder === recorder) this.takeRecorder = null;
        if (cancelled || chunks.length === 0) {
          this.takeRecording = null;
          resolve(null);
          return;
        }
        const resolvedMime = recorder.mimeType || mimeType || "audio/webm";
        const recorded: RecordedTakeAudio = {
          blob: new Blob(chunks, { type: resolvedMime }),
          mimeType: resolvedMime,
          startSongTime,
        };
        this.takeRecording = recorded;
        resolve(recorded);
      };
      recorder.onerror = () => finish(true);
      recorder.onstop = () => finish(this.takeRecordingCancelled);
    });

    recorder.start();
  }

  private stopTakeRecording(cancel: boolean): void {
    if (cancel) this.takeRecordingCancelled = true;
    const recorder = this.takeRecorder;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        /* already stopped */
      }
    }
  }

  /** Wait for any active take recording to finalize and return its audio blob. */
  async getRecordedTakeAudio(): Promise<RecordedTakeAudio | null> {
    if (this.takeRecordingPromise) return this.takeRecordingPromise;
    return this.takeRecording;
  }

  clearRecordedTakeAudio(): void {
    this.stopTakeRecording(true);
    this.takeRecording = null;
    this.takeRecordingPromise = null;
  }

  setReplayVoiceGain(enabled: boolean): void {
    if (this.replayGain) this.replayGain.gain.value = enabled ? 1 : 0;
  }

  /** Begin playback. In "mic" mode the mic must already be connected via useMic(). */
  async startPlayback(
    song: Song,
    audioBuffer: AudioBuffer | null,
    mode: InputMode,
    options: { rate: number; from: number } = { rate: 1, from: 0 },
  ): Promise<void> {
    await this.beginPlayback(song, audioBuffer, mode, options, 0.4);
  }

  /** Restart from a song-time position without adding another count-in. */
  async restartPlayback(
    song: Song,
    audioBuffer: AudioBuffer | null,
    mode: InputMode,
    options: { rate: number; from: number },
  ): Promise<void> {
    await this.beginPlayback(song, audioBuffer, mode, options, 0.02);
  }

  /** Begin replaying a previously recorded voice buffer through the pitch pipeline. */
  async startReplayPlayback(
    song: Song,
    backingBuffer: AudioBuffer | null,
    voiceBuffer: AudioBuffer,
    options: {
      rate: number;
      from: number;
      recordingStartSongTime: number;
      hearVoice: boolean;
    },
  ): Promise<void> {
    await this.beginReplayPlayback(song, backingBuffer, voiceBuffer, options, 0.4);
  }

  /** Restart replay from a loop boundary without adding another count-in. */
  async restartReplayPlayback(
    song: Song,
    backingBuffer: AudioBuffer | null,
    voiceBuffer: AudioBuffer,
    options: {
      rate: number;
      from: number;
      recordingStartSongTime: number;
      hearVoice: boolean;
    },
  ): Promise<void> {
    await this.beginReplayPlayback(song, backingBuffer, voiceBuffer, options, 0.02);
  }

  private async beginPlayback(
    song: Song,
    audioBuffer: AudioBuffer | null,
    mode: InputMode,
    options: { rate: number; from: number },
    lead: number,
  ): Promise<void> {
    const ctx = this.ensureCtx();
    await this.resumeContext(ctx);
    await this.ensurePitchPipeline(ctx);
    this.stopPlayback();
    this.clearRecordedTakeAudio();
    const at = ctx.currentTime + lead;
    this.startAt = at;
    this.rate = options.rate;
    this.offset = options.from;
    this.playbackTimelines.push({
      observedFrom: ctx.currentTime,
      startAt: at,
      offset: options.from,
      rate: options.rate,
    });
    this.playbackTimelines = this.playbackTimelines.slice(-8);
    this.resetPitchAnalysis();
    if (audioBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(this.musicGain!);
      src.start(at, songToBufferTime(options.from, options.rate));
      this.scheduled.push(src);
    }
    this.scheduleGuide(song, at, options.from, options.rate);
    if (mode === "auto") this.scheduleAutoSinger(song, at, options.from, options.rate);
    else if (mode === "mic") this.startTakeRecording(ctx);
    this._playing = true;
  }

  private async beginReplayPlayback(
    song: Song,
    backingBuffer: AudioBuffer | null,
    voiceBuffer: AudioBuffer,
    options: {
      rate: number;
      from: number;
      recordingStartSongTime: number;
      hearVoice: boolean;
    },
    lead: number,
  ): Promise<void> {
    const ctx = this.ensureCtx();
    await this.resumeContext(ctx);
    await this.ensurePitchPipeline(ctx);
    this.stopPlayback();
    this.clearRecordedTakeAudio();
    const at = ctx.currentTime + lead;
    this.startAt = at;
    this.rate = options.rate;
    this.offset = options.from;
    this.playbackTimelines.push({
      observedFrom: ctx.currentTime,
      startAt: at,
      offset: options.from,
      rate: options.rate,
    });
    this.playbackTimelines = this.playbackTimelines.slice(-8);
    this.resetPitchAnalysis();
    if (backingBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = backingBuffer;
      src.connect(this.musicGain!);
      src.start(at, songToBufferTime(options.from, options.rate));
      this.scheduled.push(src);
    }
    this.scheduleGuide(song, at, options.from, options.rate);

    const voiceSrc = ctx.createBufferSource();
    voiceSrc.buffer = voiceBuffer;
    this.setInput(voiceSrc);
    this.setReplayVoiceGain(options.hearVoice);
    voiceSrc.connect(this.replayGain!);
    const timing = computeReplayAudioTiming(
      ctx.currentTime,
      at,
      options.from,
      options.rate,
      options.recordingStartSongTime,
    );
    if (timing.bufferOffset < voiceBuffer.duration) {
      voiceSrc.start(timing.when, timing.bufferOffset);
    }
    this.scheduled.push(voiceSrc);
    this.replayActive = true;
    this._playing = true;
  }

  stopPlayback(): void {
    if (this._playing) this.pausedT = this.now();
    this.stopTakeRecording(false);
    for (const n of [...this.scheduled, ...this.autoNodes]) {
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
    }
    this.scheduled = [];
    if (this.autoNodes.length) {
      this.setInput(null);
      this.autoNodes = [];
    }
    if (this.replayActive) {
      this.setInput(null);
      this.replayActive = false;
    }
    this._playing = false;
  }

  /** Latest worker result, used by low-rate meters such as the mic test. */
  readPitch(): PitchResult | null {
    return this.inputNode && this.latestPitch ? this.latestPitch : null;
  }

  /** Remove and return all fixed-rate readings not yet consumed by the session. */
  drainPitchReadings(): PitchReading[] {
    const readings = this.pitchReadings;
    this.pitchReadings = [];
    return readings;
  }

  /** Map an audio-clock timestamp through the playback segment that produced it. */
  songTimeAt(audioTime: number): number {
    for (let index = this.playbackTimelines.length - 1; index >= 0; index--) {
      const timeline = this.playbackTimelines[index];
      if (audioTime < timeline.observedFrom) continue;
      return elapsedToSongTime(
        audioTime - timeline.startAt,
        timeline.rate,
        timeline.offset,
      );
    }
    return this.pausedT;
  }

  /**
   * Minimum-statistics noise tracker: drops fast to quieter levels, creeps up slowly
   * (~5%/s) so a sustained note isn't mistaken for background. Warms up quickly on connect.
   */
  private trackNoiseFloor(
    result: PitchResult,
    now = this.ctx?.currentTime ?? performance.now() / 1000,
  ): void {
    const dt = Math.min(0.2, this.floorAt ? now - this.floorAt : 1 / 60);
    this.floorAt = now;
    // Always learn the initial ambient signal, including a steady pitched hum.
    // After warm-up, keep clear headphone singing out of the noise estimate.
    if (now >= this.floorWarmUntil && !shouldTrackNoiseFloor(result, this.inputProfile)) return;
    const { rms } = result;
    let f = this._noiseFloor;
    if (now < this.floorWarmUntil) {
      const keep = frameRetention(0.7, dt);
      f = f * keep + rms * (1 - keep);
    }
    else if (rms < f) {
      const keep = frameRetention(0.9, dt);
      f = f * keep + rms * (1 - keep);
    }
    else f *= 1 + 0.05 * dt;
    this._noiseFloor = Math.min(0.05, f);
  }

  /** Release browser audio resources when the owning session unmounts. */
  release(): void {
    this.stopPlayback();
    this.clearRecordedTakeAudio();
    this.releaseMic();
    this.pitchWorker?.terminate();
    this.pitchWorker = null;
    this.pitchWorklet?.disconnect();
    this.pitchWorklet = null;
    this.pitchReadings = [];
    this.latestPitch = null;
    const ctx = this.ctx;
    this.ctx = null;
    this.hpf = null;
    this.pitchSetup = null;
    if (ctx && ctx.state !== "closed") void ctx.close();
  }
}
