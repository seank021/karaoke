import type { PitchResult } from "@/core/types";

export interface PitchOptions {
  minFreq?: number;
  maxFreq?: number;
  threshold?: number;
}

export function detectPitch(
  buf: Float32Array,
  sampleRate: number,
  opts: PitchOptions = {},
): PitchResult {
  const { minFreq = 65, maxFreq = 1100, threshold = 0.9 } = opts;
  const n = buf.length;

  let energy = 0;
  for (let i = 0; i < n; i++) energy += buf[i] * buf[i];
  const rms = Math.sqrt(energy / n);
  if (rms < 1e-4) return { freq: null, clarity: 0, rms };

  const maxLag = Math.min(n >> 1, Math.ceil(sampleRate / minFreq));
  const minLag = Math.floor(sampleRate / maxFreq);
  const nsdf = new Float32Array(maxLag + 1);

  for (let tau = 0; tau <= maxLag; tau++) {
    let acf = 0;
    let m = 0;
    for (let i = 0, j = tau; j < n; i++, j++) {
      const a = buf[i];
      const b = buf[j];
      acf += a * b;
      m += a * a + b * b;
    }
    nsdf[tau] = m > 0 ? (2 * acf) / m : 0;
  }

  const peaks: number[] = [];
  let tau = 1;
  while (tau < maxLag && nsdf[tau] > 0) tau++;
  while (tau < maxLag && nsdf[tau] <= 0) tau++;
  while (tau < maxLag) {
    let best = -1;
    let bestVal = -Infinity;
    while (tau < maxLag && nsdf[tau] > 0) {
      if (nsdf[tau] > bestVal) {
        bestVal = nsdf[tau];
        best = tau;
      }
      tau++;
    }
    if (best > 0) peaks.push(best);
    while (tau < maxLag && nsdf[tau] <= 0) tau++;
  }
  if (!peaks.length) return { freq: null, clarity: 0, rms };

  let globalMax = 0;
  for (const peak of peaks) globalMax = Math.max(globalMax, nsdf[peak]);
  const cutoff = threshold * globalMax;
  const pick = peaks.find((peak) => nsdf[peak] >= cutoff && peak >= minLag);
  if (pick == null) return { freq: null, clarity: 0, rms };

  const y0 = nsdf[pick - 1];
  const y1 = nsdf[pick];
  const y2 = nsdf[pick + 1] ?? y1;
  const denom = y0 - 2 * y1 + y2;
  const shift = denom !== 0 ? (0.5 * (y0 - y2)) / denom : 0;
  const period = pick + shift;
  const clarity = y1 - 0.25 * (y0 - y2) * shift;

  return { freq: sampleRate / period, clarity, rms };
}

export const hzToMidi = (frequency: number): number =>
  69 + 12 * Math.log2(frequency / 440);

export const midiToHz = (midi: number): number =>
  440 * Math.pow(2, (midi - 69) / 12);

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export const midiName = (midi: number): string =>
  NAMES[((Math.round(midi) % 12) + 12) % 12] +
  (Math.floor(Math.round(midi) / 12) - 1);

export function foldOctave(midi: number, target: number): number {
  let folded = midi;
  while (folded - target > 6) folded -= 12;
  while (target - folded > 6) folded += 12;
  return folded;
}

/** A frame counts as singing when the pitch is clear and loud enough. Shared by scoring and the mic test. */
export const isVoiced = (r: PitchResult, noiseFloor = 0): boolean =>
  r.freq != null && r.clarity > 0.8 && r.rms > Math.max(0.003, NOISE_MARGIN * noiseFloor);

/** Voice must be this many times louder than the steady background level (~+9.5 dB). */
export const NOISE_MARGIN = 3;
