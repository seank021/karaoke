import { detectPitch } from "@/core/pitch";
import type { PitchReading, PitchResult } from "@/core/types";

export const PITCH_WINDOW_SAMPLES = 2048;
export const PITCH_INTERVAL_SECONDS = 0.01;

type PitchDetector = (samples: Float32Array, sampleRate: number) => PitchResult;

/**
 * Keeps a rolling analysis window and emits one timestamped result per 10 ms of
 * contiguous audio. Kept separate from the Worker wrapper so timing is testable.
 */
export class PitchSampler {
  private readonly ring = new Float32Array(PITCH_WINDOW_SAMPLES);
  private writeAt = 0;
  private filled = 0;
  private received = 0;
  private nextAnalysisEnd = PITCH_WINDOW_SAMPLES;
  private timelineStart: number | null = null;

  constructor(
    private readonly sampleRate: number,
    private readonly detector: PitchDetector = detectPitch,
  ) {}

  reset(): void {
    this.writeAt = 0;
    this.filled = 0;
    this.received = 0;
    this.nextAnalysisEnd = PITCH_WINDOW_SAMPLES;
    this.timelineStart = null;
  }

  push(samples: Float32Array, startTime: number): PitchReading[] {
    if (!samples.length || !Number.isFinite(startTime)) return [];
    const expectedStart = this.timelineStart === null
      ? startTime
      : this.timelineStart + this.received / this.sampleRate;
    if (
      this.timelineStart === null ||
      Math.abs(startTime - expectedStart) > 1.5 / this.sampleRate
    ) {
      this.reset();
      this.timelineStart = startTime;
    }

    const readings: PitchReading[] = [];
    for (const sample of samples) {
      this.ring[this.writeAt] = sample;
      this.writeAt = (this.writeAt + 1) % PITCH_WINDOW_SAMPLES;
      this.filled = Math.min(PITCH_WINDOW_SAMPLES, this.filled + 1);
      this.received++;

      if (
        this.filled < PITCH_WINDOW_SAMPLES ||
        this.received < Math.round(this.nextAnalysisEnd)
      ) continue;

      const window = new Float32Array(PITCH_WINDOW_SAMPLES);
      const tail = PITCH_WINDOW_SAMPLES - this.writeAt;
      window.set(this.ring.subarray(this.writeAt), 0);
      window.set(this.ring.subarray(0, this.writeAt), tail);
      const result = this.detector(window, this.sampleRate);
      readings.push({
        ...result,
        time: this.timelineStart +
          (this.received - PITCH_WINDOW_SAMPLES / 2) / this.sampleRate,
      });
      this.nextAnalysisEnd += this.sampleRate * PITCH_INTERVAL_SECONDS;
    }
    return readings;
  }
}
