import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Each handler asks `gh` for a GraphQL answer and reads it defensively. The
// answers below are what GitHub sends, plus the malformed ones it can send.
const { ghMock } = vi.hoisted(() => ({ ghMock: vi.fn() }));
vi.mock("../github/gh", () => ({ gh: (args: string[]) => ghMock(args) }));

let dataDir: string;
const originalXdg = process.env.XDG_STATE_HOME;

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "github-integration-items-test-"));
  process.env.XDG_STATE_HOME = dataDir; // the caches read this when a module loads
  vi.resetModules();
  ghMock.mockReset();
});

afterEach(async () => {
  if (originalXdg === undefined) delete process.env.XDG_STATE_HOME;
  else process.env.XDG_STATE_HOME = originalXdg;
  await rm(dataDir, { recursive: true, force: true });
});

const answer = (data: unknown) => JSON.stringify({ data });

describe("listLabelsHandler", () => {
  const list = async (repository = "octo/repo") => {
    const { listLabelsHandler } = await import("./labels");
    return listLabelsHandler({ repository });
  };

  it("returns the repository's labels, with an empty description as null", async () => {
    ghMock.mockResolvedValueOnce(
      answer({
        repository: {
          labels: {
            nodes: [
              { id: "L1", name: "bug", color: "d73a4a", description: "Something is broken" },
              { id: "L2", name: "chore", color: "ededed", description: "" },
            ],
          },
        },
      }),
    );
    expect((await list()).labels).toEqual([
      { id: "L1", name: "bug", color: "d73a4a", description: "Something is broken" },
      { id: "L2", name: "chore", color: "ededed", description: null },
    ]);
  });

  it("drops a label without an id or a name", async () => {
    ghMock.mockResolvedValueOnce(
      answer({ repository: { labels: { nodes: [{ id: "", name: "x" }, { id: "L", name: "" }, { id: "L3", name: "ok", color: "fff" }, null] } } }),
    );
    expect((await list()).labels.map((l) => l.id)).toEqual(["L3"]);
  });

  it("returns no labels when the repository is missing from the answer, or the data is null", async () => {
    ghMock.mockResolvedValueOnce(answer({ repository: null }));
    expect((await list("octo/a")).labels).toEqual([]);
    ghMock.mockResolvedValueOnce(answer(null));
    expect((await list("octo/b")).labels).toEqual([]);
  });

  it("refuses a repository that is not owner/name before asking GitHub", async () => {
    await expect(list("not-a-repo")).rejects.toThrow(/not an owner\/name/);
    expect(ghMock).not.toHaveBeenCalled();
  });

  it("sends the owner and name as variables, never inside the query text", async () => {
    ghMock.mockResolvedValueOnce(answer({ repository: { labels: { nodes: [] } } }));
    await list("octo/repo");
    const args: string[] = ghMock.mock.calls[0]?.[0] ?? [];
    expect(args).toContain("owner=octo");
    expect(args).toContain("name=repo");
    expect(args.find((a) => a.startsWith("query="))).not.toContain("octo");
  });
});

describe("toggleLabelHandler", () => {
  const toggle = async (add: boolean) => {
    const { toggleLabelHandler } = await import("./labels");
    return toggleLabelHandler({ itemId: "I1", labelId: "L1", add });
  };
  const labelable = (names: string[]) => ({ labelable: { labels: { nodes: names.map((name) => ({ name })) } } });

  it("returns the item's label names after adding one", async () => {
    ghMock.mockResolvedValueOnce(answer({ addLabelsToLabelable: labelable(["bug", "p1"]) }));
    expect((await toggle(true)).labels).toEqual(["bug", "p1"]);
    expect(String(ghMock.mock.calls[0]?.[0]?.find((a: string) => a.startsWith("query=")))).toContain("addLabelsToLabelable");
  });

  it("reads the removal answer from its own field", async () => {
    ghMock.mockResolvedValueOnce(answer({ removeLabelsFromLabelable: labelable(["p1"]) }));
    expect((await toggle(false)).labels).toEqual(["p1"]);
  });

  it("returns no labels for an answer that carries none", async () => {
    ghMock.mockResolvedValueOnce(answer({ addLabelsToLabelable: null }));
    expect((await toggle(true)).labels).toEqual([]);
    ghMock.mockResolvedValueOnce(answer(null));
    expect((await toggle(true)).labels).toEqual([]);
  });
});

describe("loadCommentsHandler", () => {
  const load = async (id = "N1") => {
    const { loadCommentsHandler } = await import("./comments");
    return loadCommentsHandler({ id, force: false });
  };
  const comment = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    body: `body ${id}`,
    createdAt: "2026-01-01T00:00:00Z",
    author: { login: "octocat" },
    ...extra,
  });

  it("returns comments in order, with a discussion's replies one level down", async () => {
    ghMock.mockResolvedValueOnce(
      answer({
        node: {
          comments: {
            totalCount: 1,
            nodes: [comment("C1", { replies: { totalCount: 1, nodes: [comment("R1")] } })],
          },
        },
      }),
    );
    const out = await load();
    expect(out.comments.map((c) => [c.id, c.depth])).toEqual([
      ["C1", 0],
      ["R1", 1],
    ]);
    expect(out.truncated).toBe(false);
  });

  it("says so when there are more comments than one page, or more replies than a page", async () => {
    ghMock.mockResolvedValueOnce(answer({ node: { comments: { totalCount: 51, nodes: [comment("C1")] } } }));
    expect((await load("N2")).truncated).toBe(true);
    ghMock.mockResolvedValueOnce(
      answer({ node: { comments: { totalCount: 1, nodes: [comment("C1", { replies: { totalCount: 21, nodes: [] } })] } } }),
    );
    expect((await load("N3")).truncated).toBe(true);
  });

  it("keeps a comment whose author is gone, and drops one with no id", async () => {
    ghMock.mockResolvedValueOnce(
      answer({ node: { comments: { totalCount: 2, nodes: [comment("C1", { author: null }), comment("")] } } }),
    );
    const out = await load("N4");
    expect(out.comments).toHaveLength(1);
    expect(out.comments[0]?.author).toBeNull();
  });

  it("refuses an item GitHub no longer has, saying so", async () => {
    ghMock.mockResolvedValueOnce(answer({ node: null }));
    await expect(load("N5")).rejects.toThrow(/no longer has this item/);
    ghMock.mockResolvedValueOnce(answer(null));
    await expect(load("N6")).rejects.toThrow(/no longer has this item/);
  });
});

describe("fetchItemDetails", () => {
  const issue = { body: "Hello", createdAt: "2026-01-01T00:00:00Z", state: "OPEN", assignees: { nodes: [{ login: "octocat" }, {}] } };

  it("reads an issue's body, creation date and assignees, and says it has no branches", async () => {
    ghMock.mockResolvedValueOnce(answer({ node: issue }));
    const { fetchItemDetails } = await import("./details");
    const details = await fetchItemDetails("N1");
    expect(details).toMatchObject({ body: "Hello", createdAt: "2026-01-01T00:00:00Z", assignees: ["octocat"], branches: null, review: null });
  });

  it("refuses an item GitHub no longer has, saying so", async () => {
    const { fetchItemDetails } = await import("./details");
    ghMock.mockResolvedValueOnce(answer({ node: null }));
    await expect(fetchItemDetails("N2")).rejects.toThrow(/no longer has this item/);
    ghMock.mockResolvedValueOnce(answer(null));
    await expect(fetchItemDetails("N3")).rejects.toThrow(/no longer has this item/);
  });
});
