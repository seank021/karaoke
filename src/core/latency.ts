import type { InputProfile } from "@/core/types";

export const FALLBACK_LATENCY_SECONDS = 0.12;
export const HIGH_LATENCY_SECONDS = 0.15;
export const DEFAULT_OUTPUT_DEVICE_ID = "system-default";

export type LatencySource = "calibrated" | "estimated";
export type CalibratedLatencies = Record<string, number>;

export interface LatencySetup {
  microphoneDeviceId: string;
  outputDeviceId: string;
  inputProfile: InputProfile;
}

export interface LatencyStatus {
  seconds: number;
  source: LatencySource;
}

/** JSON avoids collisions when browser device IDs contain punctuation. */
export function latencySetupKey(setup: LatencySetup): string {
  return JSON.stringify([
    setup.microphoneDeviceId,
    setup.outputDeviceId,
    setup.inputProfile,
  ]);
}

export function isValidLatency(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 2;
}

/** Sum the browser's available audio-path estimates once output latency is available. */
export function estimateLatencySeconds(
  values: {
    outputLatency?: number;
    baseLatency?: number;
    inputLatency?: number;
  },
  fallback = FALLBACK_LATENCY_SECONDS,
): number {
  if (
    typeof values.outputLatency !== "number" ||
    !Number.isFinite(values.outputLatency) ||
    values.outputLatency <= 0
  ) {
    return fallback;
  }
  const reported = [values.outputLatency, values.baseLatency, values.inputLatency]
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0);
  const sum = reported.reduce((total, value) => total + value, 0);
  return Math.min(2, sum);
}

/** A saved calibration always wins over a fresh browser estimate. */
export function resolveLatency(
  calibrated: CalibratedLatencies,
  setup: LatencySetup,
  estimatedSeconds: number,
): LatencyStatus {
  const saved = calibrated[latencySetupKey(setup)];
  return isValidLatency(saved)
    ? { seconds: saved, source: "calibrated" }
    : { seconds: estimatedSeconds, source: "estimated" };
}

/** Resolve the active output where browsers expose it, with a stable cross-browser fallback. */
export function outputDeviceIdentity(
  devices: Pick<MediaDeviceInfo, "kind" | "deviceId" | "groupId" | "label">[],
  sinkId?: unknown,
): string {
  if (typeof sinkId === "string" && sinkId && sinkId !== "default") {
    return `sink:${sinkId}`;
  }
  const systemDefault = devices.find(
    (device) => device.kind === "audiooutput" && device.deviceId === "default",
  );
  if (systemDefault?.groupId) return `group:${systemDefault.groupId}`;
  if (systemDefault?.label) return `label:${systemDefault.label}`;
  return DEFAULT_OUTPUT_DEVICE_ID;
}
