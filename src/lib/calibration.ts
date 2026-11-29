const CLICK_COUNT = 4;
const CLICK_INTERVAL = 1;
const CLICK_DURATION = 0.01;
const MATCH_EARLY = 0.15;
const MATCH_LATE = 0.6;
const MIN_MATCHES = 3;
const REFRACTORY = 0.25;

export interface CalibrationOptions {
  signal?: AbortSignal;
  onClick?(index: number): void;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Measure input delay against four scheduled clicks using an existing audio input. */
export async function calibrateMicDelay(
  context: AudioContext,
  input: AudioNode,
  { signal, onClick }: CalibrationOptions = {},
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
      const progressTimers: ReturnType<typeof setTimeout>[] = [];
      const t0 = context.currentTime;
      const clickTimes = Array.from(
        { length: CLICK_COUNT },
        (_, index) => t0 + (index + 1) * CLICK_INTERVAL,
      );
      let noiseFloor = 0.01;
      let lastOnset = -Infinity;
      let settled = false;

      const cleanup = () => {
        clearInterval(sampleTimer);
        clearTimeout(resultTimer);
        for (const timer of progressTimers) clearTimeout(timer);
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

      for (const [index, clickTime] of clickTimes.entries()) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.setValueAtTime(1000, clickTime);
        gain.gain.setValueAtTime(0, clickTime);
        gain.gain.linearRampToValueAtTime(0.25, clickTime + 0.001);
        gain.gain.setValueAtTime(0.25, clickTime + 0.008);
        gain.gain.linearRampToValueAtTime(0, clickTime + CLICK_DURATION);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(clickTime);
        oscillator.stop(clickTime + CLICK_DURATION);
        sources.push(oscillator);

        progressTimers.push(
          setTimeout(
            () => onClick?.(index),
            Math.max(0, (clickTime - context.currentTime) * 1000),
          ),
        );
      }

      const sampleTimer = setInterval(() => {
        analyser.getFloatTimeDomainData(
          frame as Float32Array<ArrayBuffer>,
        );
        let sumSquares = 0;
        for (const sample of frame) sumSquares += sample * sample;
        const rms = Math.sqrt(sumSquares / frame.length);
        const threshold = Math.max(0.05, 4 * noiseFloor);
        const frameTime =
          context.currentTime - frame.length / context.sampleRate / 2;

        if (rms > threshold && frameTime - lastOnset >= REFRACTORY) {
          onsets.push(frameTime);
          lastOnset = frameTime;
        } else if (rms <= threshold) {
          noiseFloor = noiseFloor * 0.95 + rms * 0.05;
        }
      }, 10);

      const resultTimer = setTimeout(
        () => {
          const delays = clickTimes.flatMap((clickTime) => {
            const onset = onsets.find(
              (candidate) =>
                candidate >= clickTime - MATCH_EARLY &&
                candidate <= clickTime + MATCH_LATE,
            );
            return onset === undefined ? [] : [onset - clickTime];
          });
          finish(
            delays.length >= MIN_MATCHES
              ? Math.min(0.4, Math.max(0.03, median(delays)))
              : null,
          );
        },
        Math.max(
          0,
          (clickTimes[clickTimes.length - 1] + MATCH_LATE -
            context.currentTime) *
            1000,
        ),
      );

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
