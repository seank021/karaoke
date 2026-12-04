import { describe, expect, it } from "vitest";
import { DEFAULT_MIC_DEVICE_ID } from "@/core/microphone";
import { parseStoredPreferences, serializeStoredPreferences } from "@/core/settingsStorage";
import { DEFAULT_SETTINGS } from "@/core/types";

describe("stored settings", () => {
  it("round-trips settings and the microphone without persisting loop endpoints", () => {
    const raw = serializeStoredPreferences(
      {
        ...DEFAULT_SETTINGS,
        guideVol: 0.23,
        inputProfile: "headphones",
        loop: { enabled: true, start: 12, end: 30 },
      },
      "usb-mic",
    );
    const loaded = parseStoredPreferences(raw);

    expect(loaded.hasStoredSettings).toBe(true);
    expect(loaded.settings.guideVol).toBe(0.23);
    expect(loaded.settings.inputProfile).toBe("headphones");
    expect(loaded.settings.loop).toEqual({ enabled: true, start: 0, end: 0 });
    expect(loaded.microphoneDeviceId).toBe("usb-mic");
    expect(raw).not.toContain("\"start\"");
    expect(raw).not.toContain("\"end\"");
  });

  it("tolerates missing, corrupt, and invalid values", () => {
    expect(parseStoredPreferences(null)).toMatchObject({
      settings: DEFAULT_SETTINGS,
      microphoneDeviceId: DEFAULT_MIC_DEVICE_ID,
      hasStoredSettings: false,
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
