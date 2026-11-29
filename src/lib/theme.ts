// Stage colours and timing constants shared by renderers and UI.

export const COLORS = {
  ok: "#3ddc84",
  hi: "#ff6b6b",
  lo: "#4fa3ff",
  gold: "#ffcc33",
  text: "#e8eaff",
  dim: "#8a90c0",
  accent: "#7c5cff",
} as const;

export const FONT =
  '-apple-system, "Apple SD Gothic Neo", "Pretendard", "Noto Sans KR", system-ui, sans-serif';

export const LOOK_BACK = 2.2; // seconds of past shown left of the playhead
export const LOOK_AHEAD = 5.5; // seconds of future shown right of the playhead
export const FFT = 2048;

/** Width (CSS px) below which the stage and UI switch to compact/phone mode. */
export const COMPACT_MAX_WIDTH = 640;
/** Width (CSS px) at which the full desktop control bar replaces the mobile sheet. */
export const DESKTOP_MIN_WIDTH = 1024;
