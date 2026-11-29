import { detectPitch, isVoiced, midiToHz } from "@/lib/pitch";
import {
  calibrateMicDelay,
  type CalibrationOptions,
} from "@/lib/calibration";
import { FFT } from "@/lib/theme";
import type { InputMode, PitchResult, Song } from "@/lib/types";

export interface MicTestOptions {
  signal?: AbortSignal;
  /** Called ~25x/s with the live input loudness (RMS) and detected pitch. */
  onFrame(frame: { rms: number; freq: number | null; voiced: boolean }): void;
}

/** Web Audio wrapper: playback of backing + guide tone, mic / demo-singer input, pitch sampling. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private buf = new Float32Array(FFT);
  private guideGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private inputNode: AudioNode | null = null;
  private micStream: MediaStream | null = null;
  private autoNodes: AudioScheduledSourceNode[] = [];
  private scheduled: AudioScheduledSourceNode[] = [];
  private startAt = 0;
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
  get hasMic(): boolean {
    return this.micStream != null;
  }

  private ensureCtx(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext({ latencyHint: "interactive" });
    this.ctx = ctx;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = FFT;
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
    this.setInput(ctx.createMediaStreamSource(this.micStream));
  }

  /** Calibrate against the connected mic without creating another stream or context. */
  async calibrate(options: CalibrationOptions): Promise<number | null> {
    const ctx = this.ensureCtx();
    await ctx.resume();
    await this.useMic();
    if (!this.inputNode) return null;
    return calibrateMicDelay(ctx, this.inputNode, options);
  }

  /** Stream live level + pitch from the mic until the signal aborts. */
  async testMic({ signal, onFrame }: MicTestOptions): Promise<void> {
    const ctx = this.ensureCtx();
    await ctx.resume();
    await this.useMic();
    await new Promise<void>((resolve) => {
      const timer = setInterval(() => {
        const r = this.readPitch();
        if (r) onFrame({ rms: r.rms, freq: r.freq, voiced: isVoiced(r) });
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
    if (this.inputNode && this.analyser) {
      try {
        this.inputNode.disconnect(this.analyser);
      } catch {
        /* already disconnected */
      }
    }
    this.inputNode = node;
    if (node && this.analyser) node.connect(this.analyser);
  }

  /** Synthetic singer: follows the chart one octave down with scoops, vibrato and wrong notes. */
  private scheduleAutoSinger(song: Song, at: number): void {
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
      if (n.free) continue;
      const r = rnd();
      if (r < 0.05) continue; // skipped note
      const err = r < 0.2 ? 1.1 : r < 0.35 ? -1.1 : (rnd() - 0.5) * 0.4;
      const target = n.midi - 12 + err;
      const t0 = at + n.t0;
      const t1 = at + n.t1;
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

  private scheduleGuide(song: Song, at: number): void {
    const ctx = this.ensureCtx();
    for (const n of song.notes) {
      if (n.free) continue;
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = midiToHz(n.midi);
      const e = ctx.createGain();
      const t0 = at + n.t0;
      const t1 = at + n.t1;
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
    return this._playing && this.ctx ? this.ctx.currentTime - this.startAt : this.pausedT;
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
  ): Promise<void> {
    const ctx = this.ensureCtx();
    await ctx.resume();
    this.stopPlayback();
    const at = ctx.currentTime + 0.4;
    this.startAt = at;
    if (audioBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(this.musicGain!);
      src.start(at);
      this.scheduled.push(src);
    }
    this.scheduleGuide(song, at);
    if (mode === "auto") this.scheduleAutoSinger(song, at);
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
    return detectPitch(this.buf, this.ctx.sampleRate);
  }
}
