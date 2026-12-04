import { describe, expect, it } from "vitest";

import { detectPitch, foldOctave, hzToMidi, isVoiced, NOISE_MARGIN } from "@/core/pitch";

describe("pitch", () => {
  it("detects a 220 Hz sine wave", () => {
    const sampleRate = 48_000;
    const samples = new Float32Array(4096);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.sin((2 * Math.PI * 220 * i) / sampleRate);
    }

    const result = detectPitch(samples, sampleRate);
    expect(result.freq).not.toBeNull();
    expect(result.freq).toBeCloseTo(220, 0);
  });

  it("returns null for silence", () => {
    expect(detectPitch(new Float32Array(2048), 48_000).freq).toBeNull();
  });

  it("folds pitches by octaves toward the target", () => {
    expect(foldOctave(72, 60)).toBe(60);
    expect(foldOctave(48, 60)).toBe(60);
    expect(foldOctave(66, 60)).toBe(66);
    expect(foldOctave(67, 60)).toBe(55);
  });

  it("converts concert A to MIDI 69", () => {
    expect(hzToMidi(440)).toBe(69);
  });

  it("voices quiet headphone singing when the learned floor is low", () => {
    const quietNote = { freq: 220, clarity: 0.95, rms: 0.004 };

    expect(NOISE_MARGIN).toBe(3);
    expect(isVoiced(quietNote, 0.001)).toBe(true);
    expect(isVoiced(quietNote, 0.004)).toBe(false);
    expect(isVoiced({ ...quietNote, rms: 0.003 }, 0.001)).toBe(false);
  });
});
