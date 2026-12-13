import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BoardItem } from "../../shared/board";

const { ghMock } = vi.hoisted(() => ({ ghMock: vi.fn() }));
vi.mock("../github/gh", () => ({ gh: (args: string[]) => ghMock(args) }));

import { attachChecks } from "./checks";

const item = (id: string) => ({ id, checks: null }) as unknown as BoardItem;
const answer = (data: unknown) => JSON.stringify({ data });
const rollup = (...contexts: unknown[]) => ({
  commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: contexts } } } }] },
});
const run = (conclusion: string, name = "build") => ({
  __typename: "CheckRun",
  name,
  status: "COMPLETED",
  conclusion,
  completedAt: "2026-01-01T00:00:00Z",
});

beforeEach(() => {
  ghMock.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("attachChecks", () => {
  it("asks for nothing when no card has an id", async () => {
    const items = [item("")];
    expect(await attachChecks(items)).toEqual(items);
    expect(ghMock).not.toHaveBeenCalled();
  });

  it("attaches each pull request's folded counts by id", async () => {
    ghMock.mockResolvedValueOnce(
      answer({
        nodes: [
          { id: "P1", ...rollup(run("SUCCESS", "build"), run("FAILURE", "lint"), { __typename: "StatusContext", context: "ci", state: "PENDING" }) },
          { id: "P2", ...rollup(run("SUCCESS")) },
        ],
      }),
    );
    const out = await attachChecks([item("P1"), item("P2")]);
    expect(out[0]?.checks).toEqual({ passed: 1, failed: 1, pending: 1 });
    expect(out[1]?.checks).toEqual({ passed: 1, failed: 0, pending: 0 });
  });

  it("gives a pull request with no CI no counts at all", async () => {
    ghMock.mockResolvedValueOnce(answer({ nodes: [{ id: "P1", commits: { nodes: [{ commit: { statusCheckRollup: null } }] } }] }));
    expect((await attachChecks([item("P1")]))[0]?.checks).toBeNull();
  });

  it("skips an entry that is not an object or has no id, and keeps the rest", async () => {
    ghMock.mockResolvedValueOnce(answer({ nodes: [null, "x", { ...rollup(run("SUCCESS")) }, { id: "P1", ...rollup(run("SUCCESS")) }] }));
    const out = await attachChecks([item("P1")]);
    expect(out[0]?.checks).toEqual({ passed: 1, failed: 0, pending: 0 });
  });

  it("keeps the pull requests, without counts, when the answer has no nodes or no data", async () => {
    ghMock.mockResolvedValueOnce(answer(null));
    expect((await attachChecks([item("P1")]))[0]?.checks).toBeNull();
    ghMock.mockResolvedValueOnce(answer({ nodes: "nope" }));
    expect((await attachChecks([item("P1")]))[0]?.checks).toBeNull();
  });

  it("costs the pills and nothing else when the request fails, and logs why", async () => {
    ghMock.mockRejectedValueOnce(new Error("GitHub CLI is not authenticated."));
    const out = await attachChecks([item("P1")]);
    expect(out).toHaveLength(1);
    expect(out[0]?.checks).toBeNull();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("not authenticated"));
  });

  it("does the same when GitHub's answer is not JSON", async () => {
    ghMock.mockResolvedValueOnce("<html>502 Bad Gateway</html>");
    const out = await attachChecks([item("P1")]);
    expect(out[0]?.checks).toBeNull();
    expect(console.warn).toHaveBeenCalled();
  });
});
