"use client";
import { useSyncExternalStore } from "react";
import { COMPACT_MAX_WIDTH, DESKTOP_MIN_WIDTH } from "@/lib/theme";
export type Breakpoint = "phone" | "tablet" | "desktop";
const subscribe = (callback: () => void): (() => void) => {
  const queries = [
    window.matchMedia(`(max-width: ${COMPACT_MAX_WIDTH - 1}px)`),
    window.matchMedia(`(min-width: ${DESKTOP_MIN_WIDTH}px)`),
  ];
  queries.forEach((query) => query.addEventListener("change", callback));
  return () =>
    queries.forEach((query) => query.removeEventListener("change", callback));
};
const getSnapshot = (): Breakpoint =>
  window.matchMedia(`(max-width: ${COMPACT_MAX_WIDTH - 1}px)`).matches
    ? "phone"
    : window.matchMedia(`(min-width: ${DESKTOP_MIN_WIDTH}px)`).matches
      ? "desktop"
      : "tablet";
const getServerSnapshot = (): Breakpoint => "desktop";
export function useBreakpoint(): Breakpoint {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
