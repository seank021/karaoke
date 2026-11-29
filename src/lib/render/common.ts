import { COLORS } from "@/lib/theme";

export function roundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, h / 2, w / 2));
  g.beginPath();
  g.moveTo(x + radius, y);
  g.arcTo(x + w, y, x + w, y + h, radius);
  g.arcTo(x + w, y + h, x, y + h, radius);
  g.arcTo(x, y + h, x, y, radius);
  g.arcTo(x, y, x + w, y, radius);
  g.closePath();
}

export function diffColor(diff: number | null, tol: number): string {
  return diff != null && diff > tol
    ? COLORS.hi
    : diff != null && diff < -tol
      ? COLORS.lo
      : COLORS.ok;
}
