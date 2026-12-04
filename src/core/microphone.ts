export const DEFAULT_MIC_DEVICE_ID = "default";

export type MicrophoneFailure =
  | "blocked"
  | "not-found"
  | "in-use"
  | "insecure"
  | "unknown";

export interface MicrophoneEnvironment {
  secureContext?: boolean;
}

function errorName(error: unknown): string {
  if (typeof error === "object" && error !== null && "name" in error) {
    const name = (error as { name?: unknown }).name;
    return typeof name === "string" ? name : "";
  }
  return "";
}

/** Classify browser microphone failures without depending on DOM globals. */
export function classifyMicrophoneError(
  error: unknown,
  environment: MicrophoneEnvironment = {},
): MicrophoneFailure {
  if (environment.secureContext === false) return "insecure";

  const name = errorName(error);
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "blocked";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
    return "not-found";
  }
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") {
    return "in-use";
  }
  if (name === "SecurityError") return "insecure";
  return "unknown";
}

export function isMissingMicrophoneError(error: unknown): boolean {
  return classifyMicrophoneError(error) === "not-found";
}

export function normalizeMicrophoneDeviceId(deviceId: unknown): string {
  return typeof deviceId === "string" && deviceId.trim()
    ? deviceId
    : DEFAULT_MIC_DEVICE_ID;
}
