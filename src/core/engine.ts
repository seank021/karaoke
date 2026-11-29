import { detectPitch, isVoiced, midiToHz } from "@/core/pitch";
import {
  calibrateMicDelay,
  type CalibrationOptions,
} from "@/core/calibration";
import { FFT } from "@/lib/theme";
import type { InputMode, PitchResult, Song } from "@/core/types";
import { SimpleFilter, SoundTouch, WebAudioBufferSource } from "soundtouchjs";
import { elapsedToSongTime, songToBufferTime, songToContextTime } from "@/core/loop";

const stretchedBuffers = new WeakMap<AudioBuffer, Map<number, Promise<AudioBuffer>>>();

export interface MicTestOptions {
  signal?: AbortSignal;
  /** Called ~25x/s with the live input loudness (RMS) and detected pitch. */
  onFrame(frame: { rms: number; freq: number | null; voiced: boolean }): void;
}

/** Web Audio wrapper: playback of backing + guide tone, mic / demo-singer input, pitch sampling. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private hpf: BiquadFilterNode | null = null;
  private _noiseFloor = 0.003;
  private floorAt = 0;
  private floorWarmUntil = 0;
  private buf = new Float32Array(FFT);
  private guideGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private inputNode: AudioNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private autoNodes: AudioScheduledSourceNode[] = [];
  private scheduled: AudioScheduledSourceNode[] = [];
  private startAt = 0;
  private offset = 0;
  private rate = 1;
  private pausedT = 0;
  private _playing = false;
  private vols = { guide: 0.5, music: 0.8 };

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

  private ensureCtx(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext({ latencyHint: "interactive" });
    this.ctx = ctx;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = FFT;
    // Cut AC / fan / mains rumble below the singing range before pitch analysis.
    this.hpf = ctx.createBiquadFilter();
    this.hpf.type = "highpass";
    this.hpf.frequency.value = 75;
    this.hpf.Q.value = 0.707;
    this.hpf.connect(this.analyser);
    this.guideGain = ctx.createGain();
    this.guideGain.gain.value = this.vols.guide;
    this.guideGain.connect(ctx.destination);
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.vols.music;
    this.musicGain.connect(ctx.destination);
    return ctx;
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

  /** Connect the microphone as the pitch source. Throws on permission / device errors. */
  async useMic(): Promise<void> {
    const ctx = this.ensureCtx();
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("this browser has no microphone access (needs https or localhost)");
    }
    if (!this.micStream) {
      this.micStream = await navigator.mediaDevices.getUserMedia({
        // AEC keeps the backing track out of the mic; it can duck the singer, so AGC is on
        // to lift the voice back up. Pitch detection doesn't care about absolute level.
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true },
      });
    }
    // Reuse the live source so re-calls (dialogs, song stop) don't restart noise warm-up.
    if (this.micSource && this.inputNode === this.micSource) return;
    this.micSource ??= ctx.createMediaStreamSource(this.micStream);
    this.setInput(this.micSource);
  }

  /** Stop and forget the mic stream (it is re-acquired with processing by useMic()). */
  private releaseMic(): void {
    if (this.inputNode && this.inputNode === this.micSource) this.setInput(null);
    this.micStream?.getTracks().forEach((track) => track.stop());
    this.micStream = null;
    this.micSource = null;
  }

  /**
   * Measure the mic delay. "loopback" uses a raw stream (no echo cancellation, which would
   * erase the beeps) and listens to the app's own beeps through the speakers; "clap" listens
   * to the normal processed mic while the user claps along.
   */
  async calibrate(options: CalibrationOptions): Promise<number | null> {
    const ctx = this.ensureCtx();
    await ctx.resume();
    if (options.mode !== "loopback") {
      await this.useMic();
      if (!this.inputNode) return null;
      return calibrateMicDelay(ctx, this.inputNode, options);
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("this browser has no microphone access (needs https or localhost)");
    }
    // Chrome can share one device's processing across streams, so start from a clean slate.
    this.releaseMic();
    const raw = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    try {
      return await calibrateMicDelay(ctx, ctx.createMediaStreamSource(raw), options);
    } finally {
      raw.getTracks().forEach((track) => track.stop());
      await this.useMic().catch(() => {});
    }
  }

  /** Stream live level + pitch from the mic until the signal aborts. */
  async testMic({ signal, onFrame }: MicTestOptions): Promise<void> {
    const ctx = this.ensureCtx();
    await ctx.resume();
    await this.useMic();
    await new Promise<void>((resolve) => {
      const timer = setInterval(() => {
        const r = this.readPitch();
        if (r) onFrame({ rms: r.rms, freq: r.freq, voiced: isVoiced(r, this._noiseFloor) });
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
      this.floorWarmUntil = performance.now() + 1200;
    }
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

  private async beginPlayback(
    song: Song,
    audioBuffer: AudioBuffer | null,
    mode: InputMode,
    options: { rate: number; from: number },
    lead: number,
  ): Promise<void> {
    const ctx = this.ensureCtx();
    await ctx.resume();
    this.stopPlayback();
    const at = ctx.currentTime + lead;
    this.startAt = at;
    this.rate = options.rate;
    this.offset = options.from;
    if (audioBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(this.musicGain!);
      src.start(at, songToBufferTime(options.from, options.rate));
      this.scheduled.push(src);
    }
    this.scheduleGuide(song, at, options.from, options.rate);
    if (mode === "auto") this.scheduleAutoSinger(song, at, options.from, options.rate);
    this._playing = true;
  }

  stopPlayback(): void {
    if (this._playing) this.pausedT = this.now();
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
    this._playing = false;
  }

  /** Analyse the latest input window. Null if no input is connected. */
  readPitch(): PitchResult | null {
    if (!this.analyser || !this.inputNode || !this.ctx) return null;
    this.analyser.getFloatTimeDomainData(this.buf as Float32Array<ArrayBuffer>);
    const r = detectPitch(this.buf, this.ctx.sampleRate);
    this.trackNoiseFloor(r.rms);
    return r;
  }

  /**
   * Minimum-statistics noise tracker: drops fast to quieter levels, creeps up slowly
   * (~5%/s) so a sustained note isn't mistaken for background. Warms up quickly on connect.
   */
  private trackNoiseFloor(rms: number): void {
    const now = performance.now();
    const dt = Math.min(0.2, (now - (this.floorAt || now)) / 1000);
    this.floorAt = now;
    let f = this._noiseFloor;
    if (now < this.floorWarmUntil) f = f * 0.7 + rms * 0.3;
    else if (rms < f) f = f * 0.9 + rms * 0.1;
    else f *= 1 + 0.05 * dt;
    this._noiseFloor = Math.min(0.05, f);
  }
}
