import { COLORS } from "@/lib/theme";
import type {
  Detection,
  Note,
  NoteStat,
  Popup,
  ResultSummary,
  Settings,
  Song,
} from "@/core/types";

/** Note active at time t, or null. `notes` must be sorted by t0. */
export function noteAt(notes: Note[], t: number): Note | null {
  let lo = 0;
  let hi = notes.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].t0 <= t) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans >= 0 && t < notes[ans].t1 ? notes[ans] : null;
}

/** Nearest note's pitch; used to fold the sung pitch while no note is active. */
export function nearestTarget(notes: Note[], t: number, fallback: number): number {
  let best: Note | null = null;
  let bestDist = Infinity;
  for (const n of notes) {
    const d = t < n.t0 ? n.t0 - t : t > n.t1 ? t - n.t1 : 0;
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
    if (n.t0 > t + 10) break;
  }
  return best ? best.midi : fallback;
}

export function createNoteStats(song: Song): NoteStat[] {
  return song.notes.map(() => ({ frames: 0, hits: 0, devSum: 0, devN: 0, segs: [] }));
}

/** 0..1 credit for one note; 90% on-pitch coverage earns full marks. */
export function noteRatio(stat: NoteStat | undefined): number {
  return stat && stat.frames ? Math.min(1, stat.hits / stat.frames / 0.9) : 0;
}

/** Weighted score 0..100 over notes starting at or before `upTo`. */
export function scoreSoFar(song: Song, noteStats: NoteStat[], upTo = Infinity): number {
  let w = 0;
  let acc = 0;
  for (const n of song.notes) {
    if (!n.weight || n.t0 > upTo) continue;
    w += n.weight;
    acc += n.weight * noteRatio(noteStats[n.idx]);
  }
  return w ? (acc / w) * 100 : 0;
}

export function lineRating(q: number): { text: string; color: string } {
  if (q >= 0.9) return { text: "PERFECT", color: COLORS.gold };
  if (q >= 0.7) return { text: "GREAT", color: COLORS.ok };
  if (q >= 0.45) return { text: "GOOD", color: COLORS.lo };
  return { text: "TRY AGAIN", color: COLORS.hi };
}

/** Update per-note stats for one detection frame. */
export function recordFrame(
  song: Song,
  noteStats: NoteStat[],
  det: Detection,
  settings: Settings,
): void {
  if (det.active < 0) return;
  const note = song.notes[det.active];
  if (!note || note.free) return;
  const st = noteStats[note.idx];
  if (!st) return;
  st.frames++;
  const hit =
    det.folded != null && det.diff != null && (note.rap || Math.abs(det.diff) <= settings.tol);
  if (det.folded != null && det.diff != null && !note.rap) {
    st.devSum += det.diff;
    st.devN++;
  }
  if (hit) {
    st.hits++;
    const last = st.segs[st.segs.length - 1];
    if (last && det.t - last[1] < 0.12) last[1] = det.t;
    else st.segs.push([det.t, det.t]);
  }
}

/** Rate every line whose last note has passed; returns the newest popup, if any. */
export function rateFinishedLines(
  song: Song,
  noteStats: NoteStat[],
  doneLines: Set<number>,
  td: number,
  nowT: number,
): Popup | null {
  let popup: Popup | null = null;
  song.lines.forEach((ln, li) => {
    if (doneLines.has(li) || td < ln[ln.length - 1].t1) return;
    doneLines.add(li);
    let w = 0;
    let acc = 0;
    for (const n of ln) {
      if (!n.weight) continue;
      w += n.weight;
      acc += n.weight * noteRatio(noteStats[n.idx]);
    }
    const r = lineRating(w ? acc / w : 0);
    popup = { text: r.text, color: r.color, at: nowT };
  });
  return popup;
}

/** Stats for the results screen (legacy showResults()). */
export function summarize(song: Song, noteStats: NoteStat[], settings: Settings): ResultSummary {
  let devSum = 0;
  let devN = 0;
  let tooHigh = 0;
  let tooLow = 0;
  let voicedFrames = 0;
  let frames = 0;
  for (const n of song.notes) {
    const st = noteStats[n.idx];
    if (!st || !n.weight) continue;
    frames += st.frames;
    voicedFrames += st.devN;
    if (st.devN) {
      const mean = st.devSum / st.devN;
      devSum += st.devSum;
      devN += st.devN;
      if (mean > settings.tol) tooHigh++;
      else if (mean < -settings.tol) tooLow++;
    }
  }
  return {
    meanCents: devN ? (devSum / devN) * 100 : 0,
    tooHigh,
    tooLow,
    voicedPct: frames ? Math.round((voicedFrames / frames) * 100) : 0,
  };
}
