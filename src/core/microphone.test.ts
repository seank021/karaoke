import { describe, expect, it } from "vitest";
import { classifyMicrophoneError } from "@/core/microphone";

describe("classifyMicrophoneError", () => {
  it("classifies the actionable browser failure cases", () => {
    expect(classifyMicrophoneError({ name: "NotAllowedError" })).toBe("blocked");
    expect(classifyMicrophoneError({ name: "NotFoundError" })).toBe("not-found");
    expect(classifyMicrophoneError({ name: "NotReadableError" })).toBe("in-use");
    expect(classifyMicrophoneError({ name: "SecurityError" })).toBe("insecure");
  });

  it("prioritizes an insecure page and has a generic fallback", () => {
    expect(classifyMicrophoneError({ name: "NotAllowedError" }, { secureContext: false })).toBe("insecure");
    expect(classifyMicrophoneError(new Error("unexpected"), { secureContext: true })).toBe("unknown");
  });
});
