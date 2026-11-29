import { describe, expect, it } from "vitest";
import { parseVariants } from "@/modes/variants";

describe("parseVariants", () => {
  it("splits comma-separated values, trims whitespace, and drops empties", () => {
    expect(parseVariants(" a, b ,,  c, ")).toEqual(["a", "b", "c"]);
  });

  it("returns no variants for a missing or empty value", () => {
    expect(parseVariants(null)).toEqual([]);
    expect(parseVariants(" , ")).toEqual([]);
  });
});
