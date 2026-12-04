import { DEFAULT_MIC_DEVICE_ID, normalizeMicrophoneDeviceId } from "@/core/microphone";
import {
  DEFAULT_SETTINGS,
  type InputMode,
  type InputProfile,
  type Settings,
} from "@/core/types";

export const SETTINGS_STORAGE_KEY = "perfect-score.settings.v1";

export interface StoredPreferences {
  settings: Settings;
  microphoneDeviceId: string;
  hasStoredSettings: boolean;
}

function finiteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function inputMode(value: unknown): value is InputMode {
  return value === "mic" || value === "auto";
}

function inputProfile(value: unknown): value is InputProfile {
  return value === "headphones" || value === "speakers";
}

function defaultSettings(): Settings {
  return { ...DEFAULT_SETTINGS, loop: { ...DEFAULT_SETTINGS.loop } };
}

/** Parse independently validated preferences; invalid fields fall back one by one. */
export function parseStoredPreferences(raw: string | null): StoredPreferences {
  const fallback = {
    settings: defaultSettings(),
    microphoneDeviceId: DEFAULT_MIC_DEVICE_ID,
    hasStoredSettings: false,
  };
  if (!raw) return fallback;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return fallback;
  const saved = value as Record<string, unknown>;
  if (saved.version !== 1) return fallback;

  const settings = defaultSettings();
  if (finiteInRange(saved.tol, 0.1, 3)) settings.tol = saved.tol;
  if (typeof saved.fold === "boolean") settings.fold = saved.fold;
  if (finiteInRange(saved.latency, 0, 2)) settings.latency = saved.latency;
  if (finiteInRange(saved.guideVol, 0, 1)) settings.guideVol = saved.guideVol;
  if (finiteInRange(saved.musicVol, 0, 1)) settings.musicVol = saved.musicVol;
  if (inputMode(saved.inputMode)) settings.inputMode = saved.inputMode;
  if (inputProfile(saved.inputProfile)) settings.inputProfile = saved.inputProfile;
  if (finiteInRange(saved.rate, 0.25, 2)) settings.rate = saved.rate;
  if (typeof saved.loopEnabled === "boolean") settings.loop.enabled = saved.loopEnabled;

  return {
    settings,
    microphoneDeviceId: normalizeMicrophoneDeviceId(saved.microphoneDeviceId),
    hasStoredSettings: true,
  };
}

/** The A-B endpoints are deliberately omitted because they belong to the current song. */
export function serializeStoredPreferences(
  settings: Settings,
  microphoneDeviceId: string,
): string {
  return JSON.stringify({
    version: 1,
    tol: settings.tol,
    fold: settings.fold,
    latency: settings.latency,
    guideVol: settings.guideVol,
    musicVol: settings.musicVol,
    inputMode: settings.inputMode,
    inputProfile: settings.inputProfile,
    rate: settings.rate,
    loopEnabled: settings.loop.enabled,
    microphoneDeviceId: normalizeMicrophoneDeviceId(microphoneDeviceId),
  });
}
