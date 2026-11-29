import { COLORS, FONT, LOOK_AHEAD, LOOK_BACK } from "@/lib/theme";
import type { CanvasSize, Detection, Note, RenderState } from "@/core/types";
import { midiName } from "@/core/pitch";
import { diffColor, roundRect } from "./common";

type Rect = { x: number; y: number; w: number; h: number };
type Layout = {
  lane: Rect;
  gauge: Rect;
  playX: number;
  pps: number;
  lookAhead: number;
  lookBack: number;
  lyricsTop: number;
  barMin: number;
  traceWidth: number;
  liveRadius: number;
};

function computeLayout(size: CanvasSize): Layout {
  const { w, h, compact } = size;
  const margin = compact ? 28 : 56;
  const gaugeW = compact ? 44 : 70;
  const gap = compact ? 8 : 16;
  const laneX = margin;
  const laneW = Math.max(1, w - margin - gaugeW - gap - (compact ? 12 : 8));
  const laneY = compact ? Math.min(48, Math.max(20, h * 0.12)) : 56;
  const desiredH = compact ? h * 0.53 : Math.max(160, h * 0.58);
  const room = Math.max(60, h - laneY - (compact ? 110 : 180));
  const laneH = Math.max(60, Math.min(desiredH, room));
  const lane = { x: laneX, y: laneY, w: laneW, h: laneH };
  const gauge = { x: lane.x + lane.w + gap, y: lane.y, w: gaugeW, h: lane.h };
  const lookAhead = compact ? 4 : LOOK_AHEAD;
  const playX = lane.x + lane.w * 0.24;
  const pps = (lane.w * 0.76) / lookAhead;
  return {
    lane, gauge, playX, pps, lookAhead,
    lookBack: LOOK_BACK,
    lyricsTop: lane.y + lane.h + (compact ? 12 : 18),
    barMin: compact ? 10 : 8,
    traceWidth: compact ? 3 : 3,
    liveRadius: compact ? 7 : 8,
  };
}

function fitText(g: CanvasRenderingContext2D, text: string, maxWidth: number, fontSize: number, weight = 700): { size: number; width: number } {
  let size = fontSize;
  g.font = `${weight} ${size}px ${FONT}`;
  let width = g.measureText(text).width;
  if (width > maxWidth && width > 0) {
    size *= maxWidth / width;
    g.font = `${weight} ${size}px ${FONT}`;
    width = g.measureText(text).width;
  }
  return { size, width };
}

export function drawStage(g: CanvasRenderingContext2D, size: CanvasSize, rs: RenderState): void {
  const { w, h, compact } = size;
  g.clearRect(0, 0, w, h);
  const { song, t } = rs;
  const layout = computeLayout(size);
  const { lane, gauge, playX, pps, lookAhead, lookBack } = layout;
  const X = (time: number): number => playX + (time - t) * pps;
  let mn = Infinity;
  let mx = -Infinity;
  for (const note of song.notes) {
    if (note.t1 < t - lookBack || note.free) continue;
    if (note.t0 > t + lookAhead) break;
    mn = Math.min(mn, note.midi);
    mx = Math.max(mx, note.midi);
  }
  if (mn === Infinity) { mn = rs.view.lo + 4; mx = rs.view.hi - 4; }
  let lo = mn - 4;
  let hi = mx + 4;
  if (hi - lo < 16) { const center = (hi + lo) / 2; lo = center - 8; hi = center + 8; }
  rs.view.lo += (lo - rs.view.lo) * 0.06;
  rs.view.hi += (hi - rs.view.hi) * 0.06;
  const semi = lane.h / (rs.view.hi - rs.view.lo);
  const Y = (midi: number): number => lane.y + (rs.view.hi - midi) * semi;

  g.fillStyle = "#10142c";
  roundRect(g, lane.x, lane.y, lane.w, lane.h, 12);
  g.fill();
  g.save();
  roundRect(g, lane.x, lane.y, lane.w, lane.h, 12);
  g.clip();
  g.font = `11px ${FONT}`;
  g.textBaseline = "middle";
  for (let midi = Math.ceil(rs.view.lo); midi <= rs.view.hi; midi++) {
    const y = Y(midi);
    g.strokeStyle = midi % 12 === 0 ? "rgba(255,255,255,.16)" : "rgba(255,255,255,.05)";
    g.beginPath(); g.moveTo(lane.x, y); g.lineTo(lane.x + lane.w, y); g.stroke();
  }

  const barH = Math.max(layout.barMin, Math.min(22, semi * 0.72));
  for (const note of song.notes) {
    if (note.t1 < t - lookBack) continue;
    if (note.t0 > t + lookAhead) break;
    if (note.free) continue;
    drawNote(g, note, rs, X, Y, barH, t);
  }

  drawContour(g, song.pitchContour, t - lookBack, t + lookAhead, X, Y);

  g.lineWidth = layout.traceWidth;
  g.lineCap = "round";
  let prev: { x: number; y: number; t: number } | null = null;
  for (const detection of rs.trail) {
    if (detection.t < t - lookBack - 0.5) continue;
    if (detection.folded == null) { prev = null; continue; }
    const x = X(detection.t), y = Y(detection.folded);
    if (prev && detection.t - prev.t < 0.1) {
      g.strokeStyle = detection.active >= 0 ? diffColor(detection.diff, rs.settings.tol) : "rgba(200,200,255,.5)";
      g.beginPath(); g.moveTo(prev.x, prev.y); g.lineTo(x, y); g.stroke();
    }
    prev = { x, y, t: detection.t };
  }

  g.strokeStyle = "rgba(124,92,255,.9)";
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(playX, lane.y); g.lineTo(playX, lane.y + lane.h); g.stroke();
  drawLive(g, rs.live, rs.settings.tol, playX, Y, compact, layout.liveRadius, w);
  g.restore();

  if (!compact) {
    g.fillStyle = COLORS.dim; g.font = `11px ${FONT}`; g.textAlign = "right"; g.textBaseline = "middle";
    for (let midi = Math.ceil(rs.view.lo); midi <= rs.view.hi; midi++) {
      if (midi % 12 === 0 || midi % 12 === 7 || midi % 12 === 4) g.fillText(midiName(midi), lane.x - 8, Y(midi));
    }
    g.textAlign = "left";
  }
  drawGauge(g, gauge, rs, compact);
  drawHud(g, size, lane, rs);
  drawLyrics(g, size, song.lines, t, layout.lyricsTop);
  drawPopup(g, rs.popup, t, playX, lane.y + 36, compact);
}

/** Reference pitch line (sidecar F0 or chart-derived); gaps in the contour break the line. */
function drawContour(g: CanvasRenderingContext2D, contour: RenderState["song"]["pitchContour"], from: number, to: number, X: (time: number) => number, Y: (midi: number) => number): void {
  if (!contour?.length) return;
  g.strokeStyle = "rgba(255,255,255,.55)";
  g.lineWidth = 1.5;
  g.lineJoin = "round";
  g.beginPath();
  let open = false;
  for (const point of contour) {
    if (point.t < from) continue;
    if (point.t > to) break;
    if (point.midi == null) { open = false; continue; }
    if (open) g.lineTo(X(point.t), Y(point.midi)); else g.moveTo(X(point.t), Y(point.midi));
    open = true;
  }
  g.stroke();
}

function drawNote(g: CanvasRenderingContext2D, note: Note, rs: RenderState, X: (time: number) => number, Y: (midi: number) => number, barH: number, t: number): void {
  const x0 = X(note.t0), x1 = X(note.t1), y = Y(note.midi) - barH / 2;
  const active = t >= note.t0 && t < note.t1;
  g.fillStyle = note.golden ? "rgba(255,204,51,.18)" : "rgba(255,255,255,.13)";
  roundRect(g, x0, y, x1 - x0, barH, barH / 2); g.fill();
  g.lineWidth = active ? 2 : 1;
  g.strokeStyle = note.golden ? COLORS.gold : active ? "#fff" : "rgba(255,255,255,.45)";
  g.stroke();
  const stat = rs.noteStats[note.idx];
  if (!stat) return;
  g.save(); roundRect(g, x0, y, x1 - x0, barH, barH / 2); g.clip();
  g.fillStyle = note.golden ? COLORS.gold : COLORS.ok;
  for (const [start, end] of stat.segs) g.fillRect(X(start), y, Math.max(2, X(end) - X(start) + 2), barH);
  g.restore();
}

function drawLive(g: CanvasRenderingContext2D, live: Detection | null, tol: number, playX: number, Y: (midi: number) => number, compact: boolean, radius: number, canvasW: number): void {
  if (!live || live.folded == null) return;
  const y = Y(live.folded);
  const inNote = live.active >= 0;
  const color = inNote ? diffColor(live.diff, tol) : "#c8c8ff";
  g.fillStyle = color; g.beginPath(); g.arc(playX, y, radius, 0, Math.PI * 2); g.fill();
  if (!inNote || live.diff == null || Math.abs(live.diff) <= tol) return;
  const up = live.diff < 0;
  const targetY = Y(live.target);
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3;
  g.beginPath(); g.moveTo(playX + 18, y); g.lineTo(playX + 18, targetY + (up ? 10 : -10)); g.stroke();
  g.beginPath(); g.moveTo(playX + 18, targetY); g.lineTo(playX + 11, targetY + (up ? 12 : -12)); g.lineTo(playX + 25, targetY + (up ? 12 : -12)); g.closePath(); g.fill();
  const hint = compact ? (up ? "▲ Low" : "▼ High") : (up ? "▲ Too low · go up" : "▼ Too high · go down");
  const fontSize = compact ? 13 : 15;
  g.font = `600 ${fontSize}px ${FONT}`; g.textBaseline = "middle";
  const maxWidth = Math.max(0, Math.min(210, canvasW - playX - 36));
  const fitted = fitText(g, hint, maxWidth, fontSize, 600);
  g.font = `600 ${fitted.size}px ${FONT}`;
  g.fillText(hint, Math.min(playX + 32, canvasW - 8 - fitted.width), (y + targetY) / 2, maxWidth);
}

function drawGauge(g: CanvasRenderingContext2D, rect: Rect, rs: RenderState, compact: boolean): void {
  const { x, y, w, h } = rect;
  const live = rs.live;
  const range = 2;
  g.fillStyle = "#10142c"; roundRect(g, x, y, w, h, 10); g.fill();
  const centerY = y + h / 2, scale = (h / 2 - 12) / range;
  g.fillStyle = "rgba(61,220,132,.18)";
  g.fillRect(x + 6, centerY - rs.settings.tol * scale, Math.max(0, w - 12), rs.settings.tol * 2 * scale);
  g.strokeStyle = "rgba(255,255,255,.25)";
  for (let cents = -range; cents <= range; cents += 0.5) {
    const yy = centerY - cents * scale;
    g.beginPath(); g.moveTo(x + (cents % 1 === 0 ? 8 : 18), yy); g.lineTo(x + w - (cents % 1 === 0 ? 8 : 18), yy); g.stroke();
  }
  if (!compact) {
    g.fillStyle = COLORS.dim; g.font = `10px ${FONT}`; g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.fillText("HIGH", x + w / 2, y + 10); g.fillText("LOW", x + w / 2, y + h - 6);
  }
  if (live && live.folded != null && live.active >= 0 && live.diff != null) {
    const diff = Math.max(-range, Math.min(range, live.diff));
    const yy = centerY - diff * scale;
    g.fillStyle = diffColor(live.diff, rs.settings.tol);
    roundRect(g, x + 4, yy - 4, Math.max(0, w - 8), 8, 4); g.fill();
    g.font = `600 ${compact ? 10 : 12}px ${FONT}`;
    // Desktop: below the gauge (like the original); compact has no LOW label, so it sits inside.
    g.fillText(`${live.diff > 0 ? "+" : ""}${Math.round(live.diff * 100)}¢`, x + w / 2, compact ? y + h - 3 : y + h + 16);
  } else if (!compact && live?.midi != null) {
    g.font = `600 12px ${FONT}`; g.fillStyle = COLORS.text;
    g.fillText(midiName(live.midi), x + w / 2, y + h - 3);
  }
  g.textAlign = "left";
}

function drawHud(g: CanvasRenderingContext2D, size: CanvasSize, lane: Rect, rs: RenderState): void {
  g.textBaseline = "alphabetic";
  const progress = rs.song.duration ? Math.max(0, Math.min(1, rs.t / rs.song.duration)) : 0;
  if (size.compact) {
    const titleMax = Math.max(0, lane.w - 78);
    const title = fitText(g, rs.song.title, titleMax, 15, 700);
    g.font = `700 ${title.size}px ${FONT}`; g.fillStyle = COLORS.text;
    g.fillText(rs.song.title, lane.x, Math.max(16, lane.y - 12), titleMax);
    const barX = lane.x + lane.w - 52;
    g.fillStyle = "rgba(255,255,255,.1)"; g.fillRect(barX, 17, 44, 3);
    g.fillStyle = COLORS.accent; g.fillRect(barX, 17, 44 * progress, 3);
    if (rs.noteStats.length > 0) {
      g.fillStyle = COLORS.gold; g.font = `800 22px ${FONT}`; g.textAlign = "right";
      g.fillText(rs.score.toFixed(1), lane.x + lane.w, Math.max(39, lane.y - 8));
      g.textAlign = "left";
    }
    return;
  }
  g.fillStyle = COLORS.text; g.font = `700 18px ${FONT}`; g.fillText(rs.song.title, lane.x, 34);
  const titleWidth = g.measureText(rs.song.title).width;
  const barX = lane.x + lane.w - 260;
  g.fillStyle = COLORS.dim; g.font = `14px ${FONT}`;
  // Only show the artist when it fits between the title and the progress bar.
  if (lane.x + titleWidth + 10 + g.measureText(rs.song.artist).width < barX - 12) {
    g.fillText(rs.song.artist, lane.x + titleWidth + 10, 34);
  }
  g.fillStyle = "rgba(255,255,255,.1)"; g.fillRect(barX, 26, 120, 4);
  g.fillStyle = COLORS.accent; g.fillRect(barX, 26, 120 * progress, 4);
  if (rs.noteStats.length > 0) {
    g.textAlign = "right"; g.fillStyle = COLORS.dim; g.font = `12px ${FONT}`;
    g.fillText("SCORE", lane.x + lane.w - 70, 34);
    g.fillStyle = COLORS.gold; g.font = `800 26px ${FONT}`;
    g.fillText(rs.score.toFixed(1), lane.x + lane.w, 38); g.textAlign = "left";
  }
}

function drawLyrics(g: CanvasRenderingContext2D, size: CanvasSize, lines: Note[][], t: number, top: number): void {
  const lineIndex = lines.findIndex((line) => line.length > 0 && line[line.length - 1].t1 > t);
  if (lineIndex < 0) return;
  const base = size.compact ? Math.min(28, Math.max(18, size.w / 16)) : Math.min(44, Math.max(24, size.w / 26));
  const drawLine = (line: Note[], y: number, requested: number, live: boolean): { x0: number; size: number } => {
    let fontSize = requested;
    const maxWidth = Math.max(1, size.w - 24);
    const measure = (): { parts: { note: Note; width: number }[]; total: number } => {
      g.font = `700 ${fontSize}px ${FONT}`;
      const parts = line.map((note) => ({ note, width: g.measureText(note.text).width }));
      return { parts, total: parts.reduce((sum, part) => sum + part.width, 0) };
    };
    let measured = measure();
    if (measured.total > maxWidth && measured.total > 0) { fontSize *= maxWidth / measured.total; measured = measure(); }
    let x = (size.w - measured.total) / 2;
    const x0 = x;
    g.textBaseline = "top";
    for (const { note, width } of measured.parts) {
      g.fillStyle = live ? "rgba(232,234,255,.55)" : "rgba(232,234,255,.32)";
      g.fillText(note.text, x, y, width);
      if (live) {
        const fraction = Math.max(0, Math.min(1, (t - note.t0) / (note.t1 - note.t0)));
        if (fraction > 0) {
          g.save(); g.beginPath(); g.rect(x, y - 4, width * fraction, fontSize + 12); g.clip();
          g.fillStyle = note.golden ? COLORS.gold : "#7fe8ff";
          g.fillText(note.text, x, y, width); g.restore();
        }
      }
      x += width;
    }
    return { x0, size: fontSize };
  };
  const currentLine = lines[lineIndex];
  const current = drawLine(currentLine, top + (size.compact ? 4 : 10), base, true);
  const first = currentLine[0];
  const wait = first.t0 - t;
  if (wait > 0 && wait < 3) {
    const previousEnd = lineIndex > 0 ? lines[lineIndex - 1].at(-1)?.t1 ?? -Infinity : -Infinity;
    if (first.t0 - previousEnd > 2.5) {
      g.fillStyle = COLORS.accent;
      for (let i = 0; i < Math.ceil(wait); i++) {
        const x = current.x0 - 20 - i * 16;
        if (x >= 0) { g.beginPath(); g.arc(x, top + 10 + current.size / 2, 5, 0, Math.PI * 2); g.fill(); }
      }
    }
  }
  const next = lines[lineIndex + 1];
  if (!next || (size.compact && size.h < 480)) return;
  const nextSize = size.compact ? base * 0.75 : base * 0.7;
  const nextY = top + (size.compact ? 12 : 24) + current.size;
  if (nextY + nextSize <= size.h - 4) drawLine(next, nextY, nextSize, false);
}

function drawPopup(g: CanvasRenderingContext2D, popup: RenderState["popup"], t: number, x: number, y: number, compact: boolean): void {
  if (!popup) return;
  const age = t - popup.at;
  if (age > 1.3 || age < 0) return;
  const fontSize = compact ? 24 : 30;
  const maxWidth = Math.max(0, Math.min(400, x * 2 - 24));
  const fitted = fitText(g, popup.text, maxWidth, fontSize, 900);
  g.globalAlpha = Math.max(0, 1 - age / 1.3);
  g.fillStyle = popup.color; g.font = `900 ${fitted.size}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(popup.text, x, y - age * 20, maxWidth);
  g.globalAlpha = 1; g.textAlign = "left";
}
