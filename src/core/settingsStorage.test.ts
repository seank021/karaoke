import { describe, expect, it } from "vitest";
import { DEFAULT_MIC_DEVICE_ID } from "@/core/microphone";
import { parseStoredPreferences, serializeStoredPreferences } from "@/core/settingsStorage";
import { DEFAULT_SETTINGS } from "@/core/types";
import { latencySetupKey } from "@/core/latency";

describe("stored settings", () => {
  it("round-trips settings and the microphone without persisting loop endpoints", () => {
    const setupKey = latencySetupKey({
      microphoneDeviceId: "usb-mic",
      outputDeviceId: "wired-dac",
      inputProfile: "headphones",
    });
    const raw = serializeStoredPreferences(
      {
        ...DEFAULT_SETTINGS,
        guideVol: 0.23,
        inputProfile: "headphones",
        loop: { enabled: true, start: 12, end: 30 },
      },
      "usb-mic",
      { [setupKey]: 0.087 },
    );
    const loaded = parseStoredPreferences(raw);

    expect(loaded.hasStoredSettings).toBe(true);
    expect(loaded.settings.guideVol).toBe(0.23);
    expect(loaded.settings.inputProfile).toBe("headphones");
    expect(loaded.settings.loop).toEqual({ enabled: true, start: 0, end: 0 });
    expect(loaded.microphoneDeviceId).toBe("usb-mic");
    expect(loaded.calibratedLatencies).toEqual({ [setupKey]: 0.087 });
    expect(loaded.legacyLatency).toBeNull();
    expect(raw).not.toContain("\"start\"");
    expect(raw).not.toContain("\"end\"");
  });

  it("migrates the old global latency without mistaking it for an estimate", () => {
    const loaded = parseStoredPreferences(JSON.stringify({
      version: 1,
      latency: 0.24,
      inputProfile: "speakers",
      microphoneDeviceId: "old-mic",
    }));

    expect(loaded.legacyLatency).toBe(0.24);
    expect(loaded.calibratedLatencies).toEqual({});
    expect(loaded.settings.latency).toBe(DEFAULT_SETTINGS.latency);
  });

  it("does not migrate the legacy default as a calibration", () => {
    const loaded = parseStoredPreferences(JSON.stringify({
      version: 1,
      latency: DEFAULT_SETTINGS.latency,
      microphoneDeviceId: "old-mic",
    }));

    expect(loaded.legacyLatency).toBeNull();
    expect(loaded.calibratedLatencies).toEqual({});
  });

  it("tolerates missing, corrupt, and invalid values", () => {
    expect(parseStoredPreferences(null)).toMatchObject({
      settings: DEFAULT_SETTINGS,
      microphoneDeviceId: DEFAULT_MIC_DEVICE_ID,
      hasStoredSettings: false,
      calibratedLatencies: {},
      legacyLatency: null,
    });
    expect(parseStoredPreferences("not json").hasStoredSettings).toBe(false);

    const loaded = parseStoredPreferences(JSON.stringify({
      version: 1,
      guideVol: 9,
      latency: -1,
      inputMode: "other",
      inputProfile: "other",
      rate: null,
      microphoneDeviceId: 42,
    }));
    expect(loaded.settings).toEqual(DEFAULT_SETTINGS);
    expect(loaded.microphoneDeviceId).toBe(DEFAULT_MIC_DEVICE_ID);
  });
});
