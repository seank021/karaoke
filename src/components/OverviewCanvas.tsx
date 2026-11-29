"use client";

import { useCallback, useRef } from "react";
import { useCanvasSize } from "@/hooks/useCanvasSize";
import { drawOverview } from "@/core/render/overview";
import type { KaraokeSession } from "@/core/session";

/** Whole-song pitch graph shown inside the results dialog. */
export function OverviewCanvas({ session }: { session: KaraokeSession }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const rs = session.getRenderState();
    const g = canvas?.getContext("2d");
    if (!canvas || !g || !rs) return;
    const r = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawOverview(g, { w: r.width, h: r.height, dpr, compact: r.width < 640 }, {
      song: rs.song,
      trail: rs.trail,
      settings: rs.settings,
    });
  }, [session]);

  useCanvasSize(canvasRef, redraw);

  return (
    <canvas
      ref={canvasRef}
      className="block h-40 w-full rounded-lg bg-[#10142c] sm:h-56"
      aria-label="Whole-song pitch graph"
    />
  );
}
