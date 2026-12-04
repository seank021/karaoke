import { describe, expect, it } from "vitest";
import {
  DEFAULT_OUTPUT_DEVICE_ID,
  estimateLatencySeconds,
  latencySetupKey,
  outputDeviceIdentity,
  resolveLatency,
} from "@/core/latency";

describe("latency setup", () => {
  const setup = {
    microphoneDeviceId: "usb-mic",
    outputDeviceId: "group:wired-output",
    inputProfile: "headphones" as const,
  };

  it("keys delay by microphone, output, and input profile", () => {
    const key = latencySetupKey(setup);

    expect(latencySetupKey({ ...setup, microphoneDeviceId: "laptop-mic" })).not.toBe(key);
    expect(latencySetupKey({ ...setup, outputDeviceId: "group:bluetooth" })).not.toBe(key);
    expect(latencySetupKey({ ...setup, inputProfile: "speakers" })).not.toBe(key);
  });

  it("sums browser output, base, and microphone latency", () => {
    expect(estimateLatencySeconds({
      outputLatency: 0.08,
      baseLatency: 0.01,
      inputLatency: 0.025,
    })).toBeCloseTo(0.115);
    expect(estimateLatencySeconds({})).toBe(0.12);
    expect(estimateLatencySeconds({ baseLatency: 0.005 })).toBe(0.12);
    expect(estimateLatencySeconds({ outputLatency: 0, baseLatency: 0.005 })).toBe(0.12);
    expect(estimateLatencySeconds({ outputLatency: Number.NaN, baseLatency: -1 })).toBe(0.12);
  });

  it("never lets an estimate replace a calibration for the same setup", () => {
    const calibrated = { [latencySetupKey(setup)]: 0.237 };

    expect(resolveLatency(calibrated, setup, 0.04)).toEqual({
      seconds: 0.237,
      source: "calibrated",
    });
    expect(resolveLatency({}, setup, 0.04)).toEqual({
      seconds: 0.04,
      source: "estimated",
    });
  });

  it("selects the calibration for the active device combination", () => {
    const bluetoothSetup = { ...setup, outputDeviceId: "group:bluetooth" };
    const calibrated = {
      [latencySetupKey(setup)]: 0.08,
      [latencySetupKey(bluetoothSetup)]: 0.26,
    };

    expect(resolveLatency(calibrated, setup, 0.03).seconds).toBe(0.08);
    expect(resolveLatency(calibrated, bluetoothSetup, 0.03).seconds).toBe(0.26);
  });

  it("uses output identity when available and a stable fallback otherwise", () => {
    const devices = [{
      kind: "audiooutput" as MediaDeviceKind,
      deviceId: "default",
      groupId: "airpods-group",
      label: "Default - AirPods",
    }];

    expect(outputDeviceIdentity(devices)).toBe("group:airpods-group");
    expect(outputDeviceIdentity(devices, "wired-dac")).toBe("sink:wired-dac");
    expect(outputDeviceIdentity([])).toBe(DEFAULT_OUTPUT_DEVICE_ID);
  });
});
