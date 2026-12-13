import { beforeEach, describe, expect, it, vi } from "vitest";

// `gh.ts` and `graphql.ts` both run the CLI through `promisify(execFile)`. The
// fake carries `util.promisify.custom`, so promisifying it yields `exec`.
const { exec } = vi.hoisted(() => ({ exec: vi.fn() }));
vi.mock("node:child_process", async () => {
  const { promisify } = await import("node:util");
  return { execFile: Object.assign(() => undefined, { [promisify.custom]: exec }) };
});
vi.spyOn(console, "log").mockImplementation(() => undefined);

import { describeGhFailure, gh, resolveViewerLogin } from "./gh";
import { ghGraphqlRaw, ghMutation } from "./graphql";
import { currentRateLimit, recordRateLimit } from "./rate-limit";

const RATE = (remaining: number) => ({ cost: 1, remaining, limit: 5000, resetAt: "2026-12-13T20:00:00Z" });
const body = (data: unknown, errors?: unknown) => JSON.stringify({ data, ...(errors === undefined ? {} : { errors }) });
const ok = (stdout: string) => Promise.resolve({ stdout, stderr: "" });
/** What `execFile` rejects with when the process exits non-zero. */
const exit = (stdout: string, stderr = "", extra: Record<string, unknown> = {}) =>
  Promise.reject(Object.assign(new Error("Command failed"), { stdout, stderr, ...extra }));

const QUERY = ["api", "graphql", "-f", "query=query { viewer { login } }"];

beforeEach(() => {
  exec.mockReset();
  recordRateLimit({ rateLimit: RATE(5000) }); // a healthy budget between tests
});

describe("describeGhFailure", () => {
  it("says gh is missing when the binary is not found", () => {
    expect(describeGhFailure(Object.assign(new Error("spawn gh ENOENT"), { code: "ENOENT" }))).toMatch(/not installed/);
  });

  it("says to log in when gh reports an authentication problem", () => {
    expect(describeGhFailure(Object.assign(new Error("x"), { stderr: "To get started, run: gh auth login" }))).toMatch(
      /not authenticated/,
    );
    expect(describeGhFailure(Object.assign(new Error("x"), { stderr: "Bad Authentication token" }))).toMatch(
      /not authenticated/,
    );
  });

  it("otherwise prefers gh's own stderr, then the error's message", () => {
    expect(describeGhFailure(Object.assign(new Error("x"), { stderr: Buffer.from("  rate limited\n") }))).toBe("rate limited");
    expect(describeGhFailure(new Error("plain"))).toBe("plain");
  });
});

describe("gh", () => {
  it("returns stdout and leaves a non-GraphQL call's arguments alone", async () => {
    exec.mockReturnValueOnce(ok("a-token\n"));
    expect(await gh(["auth", "token"])).toBe("a-token\n");
    expect(exec.mock.calls[0]?.[1]).toEqual(["auth", "token"]);
  });

  it("turns a failed exit into an error that says what went wrong", async () => {
    exec.mockReturnValueOnce(exit("", "To get started, run: gh auth login"));
    await expect(gh(["auth", "token"])).rejects.toThrow(/not authenticated/);
  });

  it("adds the rateLimit sibling to a GraphQL query and remembers the budget GitHub reports", async () => {
    exec.mockReturnValueOnce(ok(body({ viewer: { login: "x" }, rateLimit: RATE(4200) })));
    await gh(QUERY);
    expect(String(exec.mock.calls[0]?.[1]?.[3])).toContain("rateLimit { cost remaining limit resetAt }");
    expect(currentRateLimit()?.remaining).toBe(4200);
  });

  it("refuses a GraphQL call below the budget floor without starting the process", async () => {
    recordRateLimit({ rateLimit: RATE(10) });
    await expect(gh(QUERY)).rejects.toThrow(/below the 100-point floor/);
    expect(exec).not.toHaveBeenCalled();
  });
});

describe("ghGraphqlRaw", () => {
  it("returns data and errors from a clean answer, and remembers the budget", async () => {
    exec.mockReturnValueOnce(ok(body({ a: 1, rateLimit: RATE(4100) })));
    const result = await ghGraphqlRaw(QUERY);
    expect(result.data).toMatchObject({ a: 1 });
    expect(result.errors).toEqual([]);
    expect(currentRateLimit()?.remaining).toBe(4100);
  });

  it("keeps the partial answer when gh exits non-zero over one bad field", async () => {
    exec.mockReturnValueOnce(exit(body({ good: 1, rateLimit: RATE(3900) }, [{ message: "no such owner" }])));
    const result = await ghGraphqlRaw(QUERY);
    expect(result.data).toMatchObject({ good: 1 });
    expect(result.errors).toEqual([{ message: "no such owner" }]);
    expect(currentRateLimit()?.remaining).toBe(3900);
  });

  it("throws gh's own explanation when it failed without a body", async () => {
    exec.mockReturnValueOnce(exit("", "To get started, run: gh auth login"));
    await expect(ghGraphqlRaw(QUERY)).rejects.toThrow(/not authenticated/);
  });

  it("throws gh's explanation when the body it failed with is not JSON", async () => {
    exec.mockReturnValueOnce(exit("<html>502 Bad Gateway</html>", "HTTP 502"));
    await expect(ghGraphqlRaw(QUERY)).rejects.toThrow("HTTP 502");
  });

  it("refuses below the budget floor without starting the process", async () => {
    recordRateLimit({ rateLimit: RATE(10) });
    await expect(ghGraphqlRaw(QUERY)).rejects.toThrow(/below the 100-point floor/);
    expect(exec).not.toHaveBeenCalled();
  });
});

describe("ghMutation", () => {
  it("resolves when GitHub reports no errors", async () => {
    exec.mockReturnValueOnce(ok(body({ merge: { ok: true } })));
    await expect(ghMutation("mutation { m }", { id: "1" })).resolves.toBeUndefined();
    expect(exec.mock.calls[0]?.[1]).toContain("id=1");
  });

  it("throws what GitHub said when a 200 answer carries errors", async () => {
    exec.mockReturnValueOnce(ok(body(null, [{ message: "Pull request is not mergeable" }, { message: "Checks pending" }])));
    await expect(ghMutation("mutation { m }", {})).rejects.toThrow("Pull request is not mergeable; Checks pending");
  });

  it("never reports success for an errors array it cannot read a message from", async () => {
    exec.mockReturnValueOnce(ok(body(null, [{}])));
    await expect(ghMutation("mutation { m }", {})).rejects.toThrow("GitHub rejected the request.");
  });
});

describe("resolveViewerLogin", () => {
  it("returns the login GitHub reports", async () => {
    exec.mockReturnValueOnce(ok(body({ viewer: { login: "octocat" } })));
    expect(await resolveViewerLogin()).toBe("octocat");
  });

  it("refuses an answer with no login", async () => {
    exec.mockReturnValueOnce(ok(body({ viewer: {} })));
    await expect(resolveViewerLogin()).rejects.toThrow(/did not return a login/);
  });
});
