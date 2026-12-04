import { AudioEngine } from "@/core/engine";
import type { CalibrationOptions } from "@/core/calibration";
import type { MicTestOptions } from "@/core/engine";
import { foldOctave, hzToMidi, isVoiced } from "@/core/pitch";
import {
  createNoteStats,
  nearestTarget,
  noteAt,
  rateFinishedLines,
  recordFrame,
  scoreSoFar,
  summarize,
} from "@/core/scoring";
import {
  DEFAULT_SETTINGS,
  type Detection,
  type NoteStat,
  type PitchReading,
  type RenderState,
  type ResultData,
  type Settings,
  type SongEntry,
} from "@/core/types";
import { microphoneFailureMessage, t } from "@/lib/copy";

/** Where a take was recorded: the mode route and the active `?v=` variants. */
export interface TakeTag {
  route: string;
  variants: string[];
}

export interface SessionCallbacks {
  onFinish(result: ResultData): void;
  onPlayingChange(playing: boolean): void;
  onError(message: string): void;
  onMicrophoneConnected?(): void;
  onMicrophoneDeviceFallback?(): void;
}

const PITCH_SMOOTHING_SAMPLES = 5;

/** One karaoke run: owns the audio engine and the scoring state, driven by tick() per frame. */
export class KaraokeSession {
  readonly engine: AudioEngine;
  private settings: Settings = { ...DEFAULT_SETTINGS };
  private entry: SongEntry | null = null;
  private trail: Detection[] = [];
  private noteStats: NoteStat[] = [];
  private lineDone = new Set<number>();
  private smooth: number[] = [];
  private lastTarget = 64;
  private rs: RenderState | null = null;
  private playbackBuffer: AudioBuffer | null = null;
  private restartingLoop = false;

  constructor(private cb: SessionCallbacks) {
    this.engine = new AudioEngine({
      onMicrophoneConnected: cb.onMicrophoneConnected,
      onMicrophoneDeviceFallback: cb.onMicrophoneDeviceFallback,
      onMicrophoneSettingsMismatch: () => cb.onError(t("micProcessingMismatch", "long")),
      onMicrophoneDisconnected: () => {
        this.stop(false);
        cb.onMicrophoneDeviceFallback?.();
        cb.onError(t("micDisconnected", "long"));
      },
    });
  }

  get playing(): boolean {
    return this.engine.playing;
  }
  get song(): SongEntry | null {
    return this.entry;
  }
  get hasTake(): boolean {
    return this.trail.length > 0;
  }

  setSettings(patch: Partial<Settings>): void {
    const prev = this.settings;
    this.settings = { ...prev, ...patch };
    if (patch.guideVol !== undefined || patch.musicVol !== undefined) {
      this.engine.setVolumes(this.settings.guideVol, this.settings.musicVol);
    }
    if (patch.inputProfile && patch.inputProfile !== prev.inputProfile) {
      void this.engine
        .setInputProfile(patch.inputProfile, this.settings.inputMode === "mic")
        .catch((error: unknown) => {
          this.cb.onError(microphoneFailureMessage(error));
        });
    }
    if (this.rs) this.rs.settings = this.settings;
    // Switching to mic while idle: connect it so the live tuner works.
    if (patch.inputMode && patch.inputMode !== prev.inputMode && !this.playing) {
      if (patch.inputMode === "mic") {
        void this.engine.useMic().catch((error: unknown) => {
          this.cb.onError(microphoneFailureMessage(error));
        });
      }
      else this.engine.setInput(null);
    }
  }

  async setMicrophoneDevice(deviceId: string): Promise<void> {
    try {
      await this.engine.setMicrophoneDevice(deviceId, this.settings.inputMode === "mic");
    } catch (error) {
      this.cb.onError(microphoneFailureMessage(error));
    }
  }

  loadSong(entry: SongEntry): void {
    this.stop(false);
    this.entry = entry;
    const first = entry.song.notes[0];
    this.engine.setIdleTime(first ? first.t0 - 2 : 0);
    this.trail = [];
    this.noteStats = [];
    this.lineDone = new Set();
    this.rs = {
      song: entry.song,
      t: this.engine.now(),
      playing: false,
      trail: this.trail,
      noteStats: this.noteStats,
      live: null,
      popup: null,
      view: { lo: 55, hi: 74 },
      score: 0,
      settings: this.settings,
    };
  }

  async decodeAudio(data: ArrayBuffer): Promise<AudioBuffer> {
    return this.engine.decodeAudio(data);
  }

  async calibrate(options: CalibrationOptions): Promise<number | null> {
    if (this.playing) throw new Error("Cannot calibrate during playback");
    return this.engine.calibrate(options);
  }

  async testMic(options: MicTestOptions): Promise<void> {
    if (this.playing) throw new Error("Cannot test the mic during playback");
    return this.engine.testMic(options);
  }

  recordMic(seconds: number, signal?: AbortSignal): Promise<Blob> {
    return this.engine.recordMic(seconds, signal);
  }

  async start(): Promise<void> {
    const entry = this.entry;
    if (!entry) return;
    this.engine.setVolumes(this.settings.guideVol, this.settings.musicVol);
    if (this.settings.inputMode === "mic") {
      try {
        await this.engine.useMic();
      } catch (e) {
        this.cb.onError(microphoneFailureMessage(e));
        return;
      }
    }
    this.trail = [];
    this.smooth = [];
    this.noteStats = createNoteStats(entry.song);
    this.lineDone = new Set();
    if (this.rs) {
      this.rs.trail = this.trail;
      this.rs.noteStats = this.noteStats;
      this.rs.popup = null;
      this.rs.score = 0;
    }
    try {
      this.playbackBuffer = entry.audioBuffer
        ? await this.engine.stretchBuffer(entry.audioBuffer, this.settings.rate)
        : null;
      await this.engine.startPlayback(entry.song, this.playbackBuffer, this.settings.inputMode, {
        rate: this.settings.rate,
        from: 0,
      });
    } catch (e) {
      this.cb.onError(`Could not prepare audio: ${e instanceof Error ? e.message : String(e)}`);
      return;
    }
    this.cb.onPlayingChange(true);
  }

  stop(showResult = true): void {
    const was = this.engine.playing;
    this.engine.stopPlayback();
    if (!was) return;
    this.cb.onPlayingChange(false);
    if (showResult && this.entry) {
      this.cb.onFinish({
        score: scoreSoFar(this.entry.song, this.noteStats),
        summary: summarize(this.entry.song, this.noteStats, this.settings),
      });
    }
    // Keep the live tuner running in mic mode.
    if (this.settings.inputMode === "mic" && this.engine.hasMic) {
      void this.engine.useMic().catch((error: unknown) => {
        this.cb.onError(microphoneFailureMessage(error));
      });
    }
  }

  private restartLoop(entry: SongEntry, rs: RenderState): void {
    const loop = this.settings.loop;
    this.restartingLoop = true;
    this.trail = this.trail.filter((d) => d.t < loop.start);
    for (const note of entry.song.notes) {
      if (note.t1 < loop.start || note.t0 > loop.end) continue;
      this.noteStats[note.idx] = { frames: 0, hits: 0, devSum: 0, devN: 0, segs: [] };
    }
    entry.song.lines.forEach((line, index) => {
      if (line.some((note) => note.t1 >= loop.start && note.t0 <= loop.end)) {
        this.lineDone.delete(index);
      }
    });
    rs.trail = this.trail;
    rs.popup = null;
    void this.engine.restartPlayback(
      entry.song,
      this.playbackBuffer,
      this.settings.inputMode,
      { rate: this.settings.rate, from: loop.start },
    ).finally(() => {
      this.restartingLoop = false;
    });
  }

  private processReading(
    reading: PitchReading,
    entry: SongEntry,
    rs: RenderState,
    now: number,
  ): "continue" | "stop" | "loop" {
    const td = this.engine.songTimeAt(reading.time) -
      (this.settings.inputMode === "mic" ? this.settings.latency : 0);
    const loop = this.settings.loop;
    if (
      this.engine.playing &&
      loop.enabled &&
      loop.end > loop.start &&
      td >= loop.end
    ) return "loop";

    const voiced = isVoiced(reading, reading.noiseFloor ?? this.engine.noiseFloor);
    let midi: number | null = null;
    if (voiced && reading.freq != null) {
      this.smooth.push(hzToMidi(reading.freq));
      if (this.smooth.length > PITCH_SMOOTHING_SAMPLES) this.smooth.shift();
      midi = [...this.smooth].sort((a, b) => a - b)[this.smooth.length >> 1];
    } else this.smooth = [];

    const notes = entry.song.notes;
    const active = noteAt(notes, td);
    const target = active && !active.free
      ? active.midi
      : nearestTarget(notes, td, this.lastTarget);
    this.lastTarget = target;
    const folded = midi == null
      ? null
      : this.settings.fold ? foldOctave(midi, target) : midi;
    const diff = folded == null ? null : folded - target;
    const det: Detection = {
      t: td,
      midi,
      folded,
      target,
      diff,
      active: active?.idx ?? -1,
      rms: reading.rms,
    };
    rs.live = det;

    if (!this.engine.playing) return "continue";
    this.trail.push(det);
    recordFrame(entry.song, this.noteStats, det, this.settings);
    const popup = rateFinishedLines(entry.song, this.noteStats, this.lineDone, td, now);
    if (popup) rs.popup = popup;
    if (!loop.enabled && td > entry.song.duration + 1.2) {
      this.stop(true);
      return "stop";
    }
    return "continue";
  }

  /** Call once per animation frame. Drains fixed-rate readings, then updates render state. */
  tick(): void {
    const entry = this.entry;
    const rs = this.rs;
    if (!entry || !rs) return;
    const t = this.engine.now();
    rs.t = t;
    rs.playing = this.engine.playing;
    rs.settings = this.settings;

    const readings = this.engine.drainPitchReadings();
    if (this.restartingLoop) return;
    if (!readings.length && !this.engine.hasInput) rs.live = null;
    for (const reading of readings) {
      const action = this.processReading(reading, entry, rs, t);
      if (action === "loop") {
        this.restartLoop(entry, rs);
        break;
      }
      if (action === "stop") break;
    }
    rs.score = scoreSoFar(entry.song, this.noteStats, this.engine.playing ? t : Infinity);
  }

  release(): void {
    this.engine.release();
  }

  getRenderState(): RenderState | null {
    return this.rs;
  }

  /** JSON-serialisable record of the last take (legacy "Save take"). */
  exportTake(tag: TakeTag = { route: "", variants: [] }): { filename: string; data: object } | null {
    const entry = this.entry;
    if (!entry || !this.trail.length) return null;
    const { song } = entry;
    const data = {
      route: tag.route,
      variants: tag.variants,
      rate: this.settings.rate,
      loop: this.settings.loop,
      inputProfile: this.settings.inputProfile,
      appliedInputSettings: this.engine.appliedInputSettings,
      song: { title: song.title, artist: song.artist, bpm: song.bpm, gap: song.gap },
      settings: { ...this.settings },
      score: scoreSoFar(song, this.noteStats),
      notes: song.notes.map((n, i) => ({
        t0: n.t0,
        t1: n.t1,
        midi: n.midi,
        text: n.text,
        type: n.type,
        hits: this.noteStats[i]?.hits,
        frames: this.noteStats[i]?.frames,
      })),
      trail: this.trail.map((d) => ({
        t: +d.t.toFixed(3),
        midi: d.midi && +d.midi.toFixed(3),
        rms: +d.rms.toFixed(4),
        note: d.active,
      })),
    };
    return {
      filename: `${song.title.replace(/[^\w가-힣-]+/g, "_")}${tag.route ? `-${tag.route.replace(/\W+/g, "")}` : ""}${tag.variants.length ? `-v_${tag.variants.join("+")}` : ""}-${Date.now()}.json`,
      data,
    };
  }
}
