import { describe, expect, it } from "vitest";
import { makeItem } from "./project-test-fixtures";
import { toDetailTarget } from "./project-detail";

const real = (overrides = {}) =>
  makeItem("PVTI_1", { id: "I_1", url: "https://github.com/o/r/issues/7", repository: "o/r", number: 7, ...overrides });

describe("toDetailTarget", () => {
  it("maps an issue: type issues, label names, owner from the repository, milestone title as detail, content id not the item id", () => {
    const target = toDetailTarget(
      real({
        labels: [{ name: "feature", color: "a2eeef" }, { name: "area: ui", color: "7057ff" }],
        milestone: { id: "M", title: "M2 Autonomous", dueOn: null },
      }),
    );
    expect(target?.type).toBe("issues");
    expect(target?.item).toMatchObject({
      id: "I_1",
      number: 7,
      repository: "o/r",
      owner: "o",
      labels: ["feature", "area: ui"],
      detail: "M2 Autonomous",
      lastCommitAt: null,
      checks: null,
      linkedIssues: [],
      relations: [],
    });
  });

  it("maps a draft pull request to draft-prs and open, closed and merged ones to open-prs", () => {
    expect(toDetailTarget(real({ kind: "pull-request", state: "draft" }))?.type).toBe("draft-prs");
    for (const state of ["open", "closed", "merged"] as const) {
      expect(toDetailTarget(real({ kind: "pull-request", state }))?.type).toBe("open-prs");
    }
  });

  it("gives null for a draft note and for an item with no url, repository or number", () => {
    expect(toDetailTarget(real({ kind: "draft" }))).toBeNull();
    expect(toDetailTarget(real({ url: null }))).toBeNull();
    expect(toDetailTarget(real({ repository: null }))).toBeNull();
    expect(toDetailTarget(real({ number: null }))).toBeNull();
  });

  it("carries the comment count, author and dates through, and has no detail without a milestone", () => {
    const target = toDetailTarget(real({ commentsCount: 4, author: "ada", createdAt: "c", updatedAt: "u" }));
    expect(target?.item).toMatchObject({ commentsCount: 4, author: "ada", createdAt: "c", updatedAt: "u", detail: null });
  });
});
