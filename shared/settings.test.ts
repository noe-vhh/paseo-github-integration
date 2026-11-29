import { describe, expect, it } from "vitest";
import { DEFAULT_BOARD_LIMIT, MAX_BOARD_LIMIT } from "./board";
import { normalizeBoardLimit } from "./settings";

describe("normalizeBoardLimit", () => {
  it("keeps a whole number in range", () => {
    expect(normalizeBoardLimit(1)).toBe(1);
    expect(normalizeBoardLimit(60)).toBe(60);
    expect(normalizeBoardLimit(MAX_BOARD_LIMIT)).toBe(MAX_BOARD_LIMIT);
  });

  it("clamps what board.load would refuse, and rounds a fraction", () => {
    expect(normalizeBoardLimit(0)).toBe(1);
    expect(normalizeBoardLimit(-5)).toBe(1);
    expect(normalizeBoardLimit(500)).toBe(MAX_BOARD_LIMIT);
    expect(normalizeBoardLimit(42.6)).toBe(43);
  });

  it("falls back to the default for anything that is not a finite number", () => {
    for (const bad of [undefined, null, "30", Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(normalizeBoardLimit(bad)).toBe(DEFAULT_BOARD_LIMIT);
    }
  });
});
