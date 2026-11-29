import { diffColor } from "@/core/render/common";
import type { CanvasSize, Detection, Settings, Song } from "@/core/types";

type OverviewData = { song: Song; trail: Detection[]; settings: Settings };

export function drawOverview(g: CanvasRenderingContext2D, size: CanvasSize, data: OverviewData): void {
  g.clearRect(0, 0, size.w, size.h);
  const notes = data.song.notes.filter((note) => !note.free);
  if (!notes.length || size.w <= 20 || size.h <= 20) return;
  const t0 = notes[0].t0 - 0.5;
  const t1 = Math.max(data.song.duration + 0.5, t0 + 1);
  const minMidi = Math.min(...notes.map((note) => note.midi)) - 3;
  const maxMidi = Math.max(...notes.map((note) => note.midi)) + 3;
  const pad = 10;
  const width = size.w - pad * 2;
  const height = size.h - pad * 2;
  const X = (time: number): number => pad + ((time - t0) / (t1 - t0)) * width;
  const Y = (midi: number): number => pad + ((maxMidi - midi) / (maxMidi - minMidi)) * height;
  const barHeight = Math.max(3, (height / (maxMidi - minMidi)) * 0.7);
  for (const note of notes) {
    g.fillStyle = note.golden ? "rgba(255,204,51,.35)" : "rgba(255,255,255,.22)";
    g.fillRect(X(note.t0), Y(note.midi) - barHeight / 2, Math.max(1, X(note.t1) - X(note.t0)), barHeight);
  }
  g.lineWidth = 1.5;
  let previous: { x: number; y: number; t: number } | null = null;
  for (const detection of data.trail) {
    if (detection.folded == null || detection.active < 0) { previous = null; continue; }
    const x = X(detection.t), y = Y(detection.folded);
    if (previous && detection.t - previous.t < 0.1) {
      g.strokeStyle = diffColor(detection.diff, data.settings.tol);
      g.beginPath(); g.moveTo(previous.x, previous.y); g.lineTo(x, y); g.stroke();
    }
    previous = { x, y, t: detection.t };
  }
}
