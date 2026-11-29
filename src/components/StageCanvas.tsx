"use client";

import { useEffect, useRef } from "react";
import { useCanvasSize } from "@/hooks/useCanvasSize";
import { drawStage } from "@/core/render/stage";
import type { KaraokeSession } from "@/core/session";

/** The live stage: runs the session tick + draw once per animation frame. */
export function StageCanvas({ session }: { session: KaraokeSession }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useCanvasSize(canvasRef);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    let raf = 0;
    const frame = () => {
      session.tick();
      const rs = session.getRenderState();
      const size = sizeRef.current;
      g.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      if (rs) drawStage(g, size, rs);
      else g.clearRect(0, 0, size.w, size.h);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [session, sizeRef]);

  return <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" aria-label="Pitch stage" />;
}
