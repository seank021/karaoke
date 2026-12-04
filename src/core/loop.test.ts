import { describe, expect, it } from "vitest";
import { clampLoop, elapsedToSongTime, songToBufferTime, songToContextTime } from "@/core/loop";

describe("loop helpers", () => {
  it("clamps loop endpoints to a finite song duration and orders them", () => {
    expect(clampLoop(-2, 50, 12)).toEqual({ start: 0, end: 12 });
    expect(clampLoop(8, 3, 12)).toEqual({ start: 8, end: 8 });
    expect(clampLoop(Number.NaN, Number.POSITIVE_INFINITY, 0)).toEqual({ start: 0, end: 0 });
  });

  it("maps song and real time at the selected tempo", () => {
    expect(elapsedToSongTime(4, 0.5, 10)).toBe(12);
    expect(songToBufferTime(10, 0.5)).toBe(20);
    expect(songToContextTime(12, 100, 10, 0.5)).toBe(104);
  });

  it.each([0.5, 0.75, 1])(
    "keeps demo-singer scheduling aligned with now() for 240 s at %sx",
    (rate) => {
      const startAt = 17;
      const songTime = 240;
      const scheduledAt = songToContextTime(songTime, startAt, 0, rate);

      expect(elapsedToSongTime(scheduledAt - startAt, rate, 0)).toBeCloseTo(songTime, 10);
    },
  );
});
