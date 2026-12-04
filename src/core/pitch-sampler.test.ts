import { describe, expect, it, vi } from "vitest";

import {
  PITCH_INTERVAL_SECONDS,
  PITCH_WINDOW_SAMPLES,
  PitchSampler,
} from "@/core/pitch-sampler";

describe("PitchSampler", () => {
  it("timestamps the middle of each window at a fixed 10 ms interval", () => {
    const sampleRate = 48_000;
    const detector = vi.fn(() => ({ freq: 220, clarity: 1, rms: 0.5 }));
    const sampler = new PitchSampler(sampleRate, detector);
    const startTime = 12.5;
    const samples = new Float32Array(PITCH_WINDOW_SAMPLES + sampleRate / 10);

    const readings = sampler.push(samples, startTime);

    expect(readings).toHaveLength(11);
    expect(readings[0].time).toBeCloseTo(
      startTime + PITCH_WINDOW_SAMPLES / 2 / sampleRate,
      10,
    );
    for (let index = 1; index < readings.length; index++) {
      expect(readings[index].time - readings[index - 1].time).toBeCloseTo(
        PITCH_INTERVAL_SECONDS,
        10,
      );
    }
    expect(detector).toHaveBeenCalledTimes(readings.length);
  });

  it("resets the audio timeline when chunks have a gap", () => {
    const sampleRate = 48_000;
    const sampler = new PitchSampler(
      sampleRate,
      () => ({ freq: null, clarity: 0, rms: 0 }),
    );

    expect(sampler.push(new Float32Array(PITCH_WINDOW_SAMPLES), 1)).toHaveLength(1);
    const afterGap = sampler.push(new Float32Array(PITCH_WINDOW_SAMPLES), 3);

    expect(afterGap).toHaveLength(1);
    expect(afterGap[0].time).toBeCloseTo(
      3 + PITCH_WINDOW_SAMPLES / 2 / sampleRate,
      10,
    );
  });
});
