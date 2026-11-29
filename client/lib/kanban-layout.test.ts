import { describe, expect, it } from "vitest";

import { boardInset, boardMinWidth, COLUMN_GAP, COLUMN_WIDTH } from "./kanban-layout";

describe("boardMinWidth", () => {
  it("is just the insets for a board with no columns, never negative", () => {
    expect(boardMinWidth(0, 20)).toBe(40);
  });

  it("has no gap for one column", () => {
    expect(boardMinWidth(1, 20)).toBe(COLUMN_WIDTH + 40);
  });

  it("counts one gap fewer than columns, and the inset on both sides", () => {
    expect(boardMinWidth(4, 20)).toBe(4 * COLUMN_WIDTH + 3 * COLUMN_GAP + 40);
  });
});

describe("boardInset", () => {
  it("is tighter on a compact window", () => {
    expect(boardInset(true)).toBeLessThan(boardInset(false));
  });
});
