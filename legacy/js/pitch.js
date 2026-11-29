// Monophonic pitch detection with the McLeod Pitch Method (MPM):
// P. McLeod & G. Wyvill, "A Smarter Way to Find Pitch", ICMC 2005.
// Same algorithm family as the `pitchy` npm package; kept dependency-free here so the
// detector can be swapped later (e.g. CREPE / PESTO via ONNX) behind the same interface.

export function detectPitch(buf, sampleRate, opts = {}) {
  const { minFreq = 65, maxFreq = 1100, threshold = 0.9 } = opts;
  const n = buf.length;

  let energy = 0;
  for (let i = 0; i < n; i++) energy += buf[i] * buf[i];
  const rms = Math.sqrt(energy / n);
  if (rms < 1e-4) return { freq: null, clarity: 0, rms };

  const maxLag = Math.min(n >> 1, Math.ceil(sampleRate / minFreq));
  const minLag = Math.floor(sampleRate / maxFreq);
  const nsdf = new Float32Array(maxLag + 1);

  // Normalised square difference function.
  for (let tau = 0; tau <= maxLag; tau++) {
    let acf = 0, m = 0;
    for (let i = 0, j = tau; j < n; i++, j++) {
      const a = buf[i], b = buf[j];
      acf += a * b;
      m += a * a + b * b;
    }
    nsdf[tau] = m > 0 ? (2 * acf) / m : 0;
  }

  // Key maxima: highest point of each positive lobe after the first negative zero crossing.
  const peaks = [];
  let tau = 1;
  while (tau < maxLag && nsdf[tau] > 0) tau++;
  while (tau < maxLag && nsdf[tau] <= 0) tau++;
  while (tau < maxLag) {
    let best = -1, bestVal = -Infinity;
    while (tau < maxLag && nsdf[tau] > 0) {
      if (nsdf[tau] > bestVal) { bestVal = nsdf[tau]; best = tau; }
      tau++;
    }
    if (best > 0) peaks.push(best);
    while (tau < maxLag && nsdf[tau] <= 0) tau++;
  }
  if (!peaks.length) return { freq: null, clarity: 0, rms };

  let globalMax = 0;
  for (const p of peaks) globalMax = Math.max(globalMax, nsdf[p]);
  const cutoff = threshold * globalMax;
  const pick = peaks.find((p) => nsdf[p] >= cutoff && p >= minLag);
  if (pick == null) return { freq: null, clarity: 0, rms };

  // Parabolic interpolation around the peak.
  const y0 = nsdf[pick - 1], y1 = nsdf[pick], y2 = nsdf[pick + 1] ?? y1;
  const denom = y0 - 2 * y1 + y2;
  const shift = denom !== 0 ? (0.5 * (y0 - y2)) / denom : 0;
  const period = pick + shift;
  const clarity = y1 - 0.25 * (y0 - y2) * shift;

  return { freq: sampleRate / period, clarity, rms };
}

export const hzToMidi = (f) => 69 + 12 * Math.log2(f / 440);
export const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const midiName = (m) => NAMES[((Math.round(m) % 12) + 12) % 12] + (Math.floor(Math.round(m) / 12) - 1);

// Shift a sung pitch by whole octaves so it lands closest to the target
// (lets men/women/children sing the same chart, as UltraStar and karaoke machines do).
export function foldOctave(midi, target) {
  let m = midi;
  while (m - target > 6) m -= 12;
  while (target - m > 6) m += 12;
  return m;
}
