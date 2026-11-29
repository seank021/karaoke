const BEAT_INTERVAL = 0.8;
const BEAT_DURATION = 0.01;
const LOOKAHEAD = 2;
const MATCH_EARLY = 0.15;
const MATCH_LATE = 0.6;
const REQUIRED_STREAK = 4;
const MAX_SPREAD = 0.15;
const TIMEOUT = 30;
const REFRACTORY = 0.25;
const LEVEL_INTERVAL = 40;

export interface CalibrationOptions {
  signal?: AbortSignal;
  /** Fired when each metronome beat sounds. */
  onBeat?(index: number): void;
  /** Live input loudness (RMS, 0..1) for the level meter. */
  onLevel?(level: number): void;
  /** Current run of consecutive heard beats. */
  onStreak?(count: number): void;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Play a steady beat and wait for the user to clap along on an existing audio
 * input. Resolves with the median delay (seconds) once four consecutive beats
 * were heard consistently, or null after a timeout.
 */
export async function calibrateMicDelay(
  context: AudioContext,
  input: AudioNode,
  { signal, onBeat, onLevel, onStreak }: CalibrationOptions = {},
): Promise<number | null> {
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0;
  input.connect(analyser);

  try {
    return await new Promise<number | null>((resolve, reject) => {
      const frame = new Float32Array(analyser.fftSize);
      const onsets: number[] = [];
      const sources: OscillatorNode[] = [];
      const beatTimers: ReturnType<typeof setTimeout>[] = [];
      const t0 = context.currentTime;
      const beatTime = (index: number) => t0 + 1 + index * BEAT_INTERVAL;
      let scheduled = 0;
      let evaluated = 0;
      let delays: number[] = [];
      let noiseFloor = 0.01;
      let lastOnset = -Infinity;
      let lastLevelAt = 0;
      let settled = false;

      const cleanup = () => {
        clearInterval(timer);
        for (const t of beatTimers) clearTimeout(t);
        for (const source of sources) {
          try {
            source.stop();
          } catch {
            // The short burst may already have ended.
          }
        }
        signal?.removeEventListener("abort", abort);
      };
      const finish = (result: number | null) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };
      const abort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new DOMException("Calibration cancelled", "AbortError"));
      };

      const scheduleBeat = (index: number) => {
        const at = beatTime(index);
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.setValueAtTime(1000, at);
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.25, at + 0.001);
        gain.gain.setValueAtTime(0.25, at + 0.008);
        gain.gain.linearRampToValueAtTime(0, at + BEAT_DURATION);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(at);
        oscillator.stop(at + BEAT_DURATION);
        sources.push(oscillator);
        beatTimers.push(
          setTimeout(
            () => onBeat?.(index),
            Math.max(0, (at - context.currentTime) * 1000),
          ),
        );
      };

      const timer = setInterval(() => {
        const now = context.currentTime;

        // Keep a short queue of upcoming beats scheduled.
        while (beatTime(scheduled) < now + LOOKAHEAD) scheduleBeat(scheduled++);

        analyser.getFloatTimeDomainData(frame as Float32Array<ArrayBuffer>);
        let sumSquares = 0;
        for (const sample of frame) sumSquares += sample * sample;
        const rms = Math.sqrt(sumSquares / frame.length);
        const threshold = Math.max(0.05, 4 * noiseFloor);
        const frameTime = now - frame.length / context.sampleRate / 2;

        if (rms > threshold && frameTime - lastOnset >= REFRACTORY) {
          onsets.push(frameTime);
          lastOnset = frameTime;
        } else if (rms <= threshold) {
          noiseFloor = noiseFloor * 0.95 + rms * 0.05;
        }

        if (performance.now() - lastLevelAt >= LEVEL_INTERVAL) {
          lastLevelAt = performance.now();
          onLevel?.(rms);
        }

        // Judge every beat whose matching window has fully elapsed.
        while (beatTime(evaluated) + MATCH_LATE <= now) {
          const at = beatTime(evaluated);
          const onset = onsets.find(
            (c) => c >= at - MATCH_EARLY && c <= at + MATCH_LATE,
          );
          if (onset === undefined) delays = [];
          else delays = [...delays, onset - at].slice(-REQUIRED_STREAK);
          evaluated++;
          onStreak?.(delays.length);

          if (delays.length === REQUIRED_STREAK) {
            const spread = Math.max(...delays) - Math.min(...delays);
            if (spread <= MAX_SPREAD) {
              finish(Math.min(0.4, Math.max(0.03, median(delays))));
              return;
            }
            // Inconsistent timing: drop the oldest and keep listening.
            delays = delays.slice(1);
            onStreak?.(delays.length);
          }
        }

        if (now - t0 > TIMEOUT) finish(null);
      }, 10);

      if (signal?.aborted) abort();
      else signal?.addEventListener("abort", abort, { once: true });
    });
  } finally {
    try {
      input.disconnect(analyser);
    } catch {
      // The input may have been disconnected while calibration was open.
    }
  }
}
