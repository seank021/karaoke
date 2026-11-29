"use client";

import { useEffect, useRef, type RefObject } from "react";
import { COMPACT_MAX_WIDTH } from "@/lib/theme";
import type { CanvasSize } from "@/core/types";

/**
 * Keeps a canvas sized to its element (device-pixel aware) and exposes the current CanvasSize
 * through a ref, so drawing code can read it every frame without re-rendering.
 * `onResize` fires after each resize (e.g. to redraw a static canvas).
 */
export function useCanvasSize(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  onResize?: () => void,
): RefObject<CanvasSize> {
  const sizeRef = useRef<CanvasSize>({ w: 0, h: 0, dpr: 1, compact: false });
  const onResizeRef = useRef(onResize);
  useEffect(() => {
    onResizeRef.current = onResize;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const apply = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      sizeRef.current = { w: r.width, h: r.height, dpr, compact: r.width < COMPACT_MAX_WIDTH };
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      onResizeRef.current?.();
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [canvasRef]);

  return sizeRef;
}
