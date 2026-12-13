import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertBudget,
  assertCanSpend,
  canSpend,
  currentRateLimit,
  injectRateLimit,
  prepareGraphqlArgs,
  recordRateLimit,
} from "./rate-limit";

const reading = (remaining: number) => ({ cost: 4, remaining, limit: 5000, resetAt: "2026-11-29T13:00:00Z" });

const RATE_LIMIT = "rateLimit { cost remaining limit resetAt }";

describe("canSpend", () => {
  it("allows a spend that leaves the 100-point reserve and refuses one that does not", () => {
    expect(canSpend(reading(1000), 900)).toBe(true);
    expect(canSpend(reading(1000), 901)).toBe(false);
    expect(canSpend(reading(50), 1)).toBe(false);
  });

  it("allows anything before the first reading, when there is nothing to refuse on", () => {
    expect(canSpend(null, 10_000)).toBe(true);
  });
});

describe("the remembered reading", () => {
  // The reading is module state, so every test ends by putting a healthy one back.
  afterEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    recordRateLimit({ rateLimit: reading(5000) });
    vi.restoreAllMocks();
  });

  it("is remembered from the rateLimit sibling of a response", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    recordRateLimit({ rateLimit: reading(4321) });
    expect(currentRateLimit()?.remaining).toBe(4321);
  });

  it("ignores a response without a well-formed rateLimit, keeping the last reading", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    recordRateLimit({ rateLimit: reading(4000) });
    recordRateLimit({ rateLimit: { cost: "4", remaining: 1, limit: 5000, resetAt: "x" } });
    recordRateLimit({ viewer: {} });
    recordRateLimit(null);
    expect(currentRateLimit()?.remaining).toBe(4000);
  });

  it("refuses the next request below the floor, and names when the budget comes back", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    recordRateLimit({ rateLimit: reading(99) });
    expect(() => assertBudget()).toThrow(/2026-11-29T13:00:00Z/);
    recordRateLimit({ rateLimit: reading(100) });
    expect(() => assertBudget()).not.toThrow();
  });

  it("refuses a request known to be too big, and says what it needs", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    recordRateLimit({ rateLimit: reading(1000) });
    expect(() => assertCanSpend(901, "A full sweep")).toThrow(/A full sweep needs about 901/);
    expect(() => assertCanSpend(900, "A full sweep")).not.toThrow();
  });
});

describe("injectRateLimit", () => {
  it("adds the rateLimit sibling right after the operation's opening brace", () => {
    const out = injectRateLimit("query { viewer { login } }");
    expect(out).toBe(`query {\n  ${RATE_LIMIT} viewer { login } }`);
  });

  it("lands in the operation, not in the variable list", () => {
    const out = injectRateLimit("query($owner: String!, $n: Int!) { user(login: $owner) { id } }");
    expect(out.indexOf(RATE_LIMIT)).toBeGreaterThan(out.indexOf(") {"));
  });

  it("skips leading fragment definitions, whose braces are not the operation's", () => {
    const query = "fragment A on Issue { id title }\nfragment B on Repo { name }\nquery { search { nodes { ...A } } }";
    const out = injectRateLimit(query);
    expect(out.startsWith("fragment A on Issue { id title }\nfragment B on Repo { name }")).toBe(true);
    expect(out.indexOf(RATE_LIMIT)).toBeGreaterThan(out.indexOf("query {"));
    expect(out.match(/rateLimit/g)).toHaveLength(1);
  });

  it("handles nested braces inside a fragment", () => {
    const out = injectRateLimit("fragment A on Issue { labels { nodes { name } } }\nquery { viewer { id } }");
    expect(out.indexOf(RATE_LIMIT)).toBeGreaterThan(out.indexOf("query {"));
  });

  it("returns a query with no braces unchanged", () => {
    expect(injectRateLimit("query")).toBe("query");
  });

  it("refuses a fragment whose braces never close, rather than guessing", () => {
    expect(() => injectRateLimit("fragment A on Issue { id\nquery { viewer { id } }")).toThrow(/Unbalanced braces/);
  });
});

describe("prepareGraphqlArgs", () => {
  it("rewrites only the query field and leaves the other arguments alone", () => {
    const args = ["api", "graphql", "-f", "query=query { viewer { login } }", "-f", "owner=octocat", "-F", "n=5"];
    const out = prepareGraphqlArgs(args);
    expect(out[3]).toContain(RATE_LIMIT);
    expect(out.filter((_, i) => i !== 3)).toEqual(args.filter((_, i) => i !== 3));
  });

  it("does not mutate the arguments it was given", () => {
    const args = ["api", "graphql", "-f", "query=query { viewer { id } }"];
    const copy = [...args];
    prepareGraphqlArgs(args);
    expect(args).toEqual(copy);
  });

  it("returns the arguments unchanged when there is no query field", () => {
    const args = ["api", "user", "-f", "name=x"];
    expect(prepareGraphqlArgs(args)).toEqual(args);
  });

  it("only rewrites a -f value that starts with query=, not one that merely contains it", () => {
    const args = ["api", "graphql", "-f", "note=query=hello { x }"];
    expect(prepareGraphqlArgs(args)).toEqual(args);
  });
});
