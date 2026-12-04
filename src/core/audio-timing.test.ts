import { describe, expect, it } from "vitest";

import { frameRetention } from "@/core/engine";

describe("fixed-rate audio timing", () => {
  it("keeps frame-based noise-floor time constants equivalent at 10 ms", () => {
    const tenMillisecondDrop = frameRetention(0.9, 0.01);
    const tenMillisecondWarmup = frameRetention(0.7, 0.01);

    expect(Math.pow(tenMillisecondDrop, 100)).toBeCloseTo(Math.pow(0.9, 60), 12);
    expect(Math.pow(tenMillisecondWarmup, 100)).toBeCloseTo(Math.pow(0.7, 60), 12);
  });
});
