import { describe, expect, it } from "vitest";
import { projectNotices } from "./project-notices";

const project = (overrides = {}) =>
  ({ items: [1, 2, 3], totalCount: 10, truncated: true, viewsError: null, ...overrides }) as never;
const noop = () => {};

describe("projectNotices", () => {
  it("says nothing before the project has loaded", () => {
    expect(projectNotices(null, 1000, false, noop, null)).toEqual({ viewsError: null, truncatedNote: null, loadMore: null });
  });

  it("says how much was shown and offers the next step when the project was cut short", () => {
    const notices = projectNotices(project(), 1000, false, noop, null);
    expect(notices.truncatedNote).toBe("Showing 3 of 10 items.");
    // 7 are left, so the button promises 7, not a full step.
    expect(notices.loadMore).toMatchObject({ label: "Load 7 more", busy: false });
  });

  it("offers a full step when more is left than a step, and reports why a Load more failed", () => {
    const big = project({ items: Array.from({ length: 1000 }, () => 1), totalCount: 4000 });
    expect(projectNotices(big, 1000, false, noop, null).loadMore?.label).toBe("Load 1000 more");
    expect(projectNotices(big, 1000, false, noop, "not enough budget").truncatedNote).toBe(
      "Showing 1000 of 4000 items. Could not load more: not enough budget",
    );
  });

  it("offers no button at the ceiling or when nothing was cut short, and reports a load in progress", () => {
    expect(projectNotices(project(), null, false, noop, null).loadMore).toBeNull();
    expect(projectNotices(project({ truncated: false }), 1000, false, noop, null)).toMatchObject({ truncatedNote: null, loadMore: null });
    expect(projectNotices(project(), 1000, true, noop, null).loadMore?.busy).toBe(true);
  });
});
