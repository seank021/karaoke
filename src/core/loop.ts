/** Clamp an A-B loop to a song, keeping the end at or after the start. */
export function clampLoop(start: number, end: number, duration: number): { start: number; end: number } {
  const limit = Math.max(0, Number.isFinite(duration) ? duration : 0);
  const a = Math.min(limit, Math.max(0, Number.isFinite(start) ? start : 0));
  const b = Math.min(limit, Math.max(a, Number.isFinite(end) ? end : a));
  return { start: a, end: b };
}

/** Map elapsed real seconds to song seconds at a playback rate. */
export function elapsedToSongTime(elapsed: number, rate: number, offset = 0): number {
  return elapsed * rate + offset;
}

/** Map song seconds to a position in the tempo-stretched backing buffer. */
export function songToBufferTime(songTime: number, rate: number): number {
  return songTime / rate;
}

/** Map a song-time note boundary to its scheduled AudioContext time. */
export function songToContextTime(songTime: number, startAt: number, offset: number, rate: number): number {
  return startAt + (songTime - offset) / rate;
}
