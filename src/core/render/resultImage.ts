import { drawOverview } from "@/core/render/overview";
import { COLORS, FONT } from "@/lib/theme";
import { formatSummary, t } from "@/lib/copy";
import type { Detection, ResultData, Settings, Song } from "@/core/types";

const W = 1200;
const H = 720;
const SCALE = 2;
const PAD = 48;

function offscreen(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w * SCALE;
  c.height = h * SCALE;
  return c;
}

/** Render a shareable PNG of the results: title, score, summary and the whole-song pitch graph. */
export function renderResultImage(
  data: { song: Song; trail: Detection[]; settings: Settings },
  result: ResultData,
): Promise<Blob> {
  const canvas = offscreen(W, H);
  const g = canvas.getContext("2d")!;
  g.scale(SCALE, SCALE);
  g.fillStyle = "#0b0e1f";
  g.fillRect(0, 0, W, H);
  g.textAlign = "center";

  g.fillStyle = COLORS.dim;
  g.font = `500 20px ${FONT}`;
  g.fillText(data.song.title, W / 2, 56);

  g.font = `600 16px ${FONT}`;
  g.fillText("S C O R E", W / 2, 100);

  g.fillStyle = COLORS.gold;
  g.font = `800 120px ${FONT}`;
  g.fillText(result.score.toFixed(1), W / 2, 214);

  g.fillStyle = COLORS.text;
  g.font = `400 20px ${FONT}`;
  g.fillText(formatSummary(result.summary, "long"), W / 2, 262);

  // Graph is drawn on its own canvas because drawOverview clears its target first.
  const gw = W - PAD * 2;
  const gh = 330;
  const graph = offscreen(gw, gh);
  const gg = graph.getContext("2d")!;
  gg.scale(SCALE, SCALE);
  drawOverview(gg, { w: gw, h: gh, dpr: SCALE, compact: false }, data);
  g.fillStyle = "#10142c";
  g.beginPath();
  g.roundRect(PAD, 290, gw, gh, 12);
  g.fill();
  g.drawImage(graph, PAD, 290, gw, gh);

  const legend: [string, string][] = [
    [t("onPitch", "long"), COLORS.ok],
    [t("tooHigh", "long"), COLORS.hi],
    [t("tooLow", "long"), COLORS.lo],
    [t("targetNote", "long"), "rgba(255,255,255,.45)"],
  ];
  g.font = `400 16px ${FONT}`;
  g.textAlign = "left";
  const widths = legend.map(([label]) => g.measureText(label).width + 28);
  let x = (W - (widths.reduce((a, b) => a + b, 0) + 20 * (legend.length - 1))) / 2;
  legend.forEach(([label, color], i) => {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, 664, 14, 8, 2);
    g.fill();
    g.fillStyle = COLORS.dim;
    g.fillText(label, x + 22, 673);
    x += widths[i] + 20;
  });

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("image export failed"))), "image/png"),
  );
}
