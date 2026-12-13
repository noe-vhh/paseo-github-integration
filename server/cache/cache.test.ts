import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Cache } from "./cache";

// `Cache` reads `XDG_STATE_HOME` (via `cacheDataDir`) once per instance, at
// construction time, so every test gets its own throwaway directory under the
// OS temp dir rather than touching the real user state directory.
let dataDir: string;
const originalXdgStateHome = process.env.XDG_STATE_HOME;

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "github-integration-cache-test-"));
  process.env.XDG_STATE_HOME = dataDir;
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
});

afterEach(async () => {
  vi.useRealTimers();
  if (originalXdgStateHome === undefined) delete process.env.XDG_STATE_HOME;
  else process.env.XDG_STATE_HOME = originalXdgStateHome;
  await rm(dataDir, { recursive: true, force: true });
});

describe("Cache.get", () => {
  it("answers from memory within the TTL without calling the loader again", async () => {
    const cache = new Cache<number>("ttl-hit");
    const load = vi.fn().mockResolvedValue(1);
    expect(await cache.get("k", 10_000, load)).toBe(1);
    vi.setSystemTime(1_000_000 + 9_999);
    expect(await cache.get("k", 10_000, load)).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("reloads once the entry is older than the TTL", async () => {
    const cache = new Cache<number>("ttl-miss");
    const load = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    expect(await cache.get("k", 10_000, load)).toBe(1);
    vi.setSystemTime(1_000_000 + 10_001);
    expect(await cache.get("k", 10_000, load)).toBe(2);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("shares one in-flight load between concurrent callers for the same key", async () => {
    const cache = new Cache<number>("single-flight");
    const load = vi.fn().mockResolvedValue(7);
    // Both calls are issued before either resolves, so the second must join
    // the first's in-flight sweep rather than starting its own.
    const [first, second] = await Promise.all([
      cache.get("k", 10_000, load),
      cache.get("k", 10_000, load),
    ]);
    expect(first).toBe(7);
    expect(second).toBe(7);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("persists across instances so a fresh Cache resumes without reloading", async () => {
    const first = new Cache<string>("persisted");
    await first.get("k", 10_000, () => Promise.resolve("stored value"));

    const second = new Cache<string>("persisted");
    const load = vi.fn().mockResolvedValue("should not be used");
    // Same faked "current" time, so the entry the second instance hydrates
    // from disk is still within its TTL: a real reload here would mean
    // persistence did not actually round-trip.
    expect(await second.get("k", 10_000, load)).toBe("stored value");
    expect(load).not.toHaveBeenCalled();
  });

  it("writes JSON to the on-disk cache file a persisted instance can read back", async () => {
    const cache = new Cache<string>("on-disk");
    await cache.get("k", 10_000, () => Promise.resolve("v"));
    const raw = await readFile(join(dataDir, "paseo-github-integration", "cache", "on-disk.json"), "utf8");
    const parsed = JSON.parse(raw) as Record<string, { value: string; storedAt: number }>;
    expect(parsed.k?.value).toBe("v");
  });
});

describe("Cache file permissions", () => {
  it("creates the cache file at 0600 and its directory at 0700", async () => {
    const cache = new Cache<string>("perm-fresh");
    await cache.get("k", 10_000, () => Promise.resolve("v"));

    const cacheDir = join(dataDir, "paseo-github-integration", "cache");
    const fileStat = await stat(join(cacheDir, "perm-fresh.json"));
    const dirStat = await stat(cacheDir);
    expect(fileStat.mode & 0o777).toBe(0o600);
    expect(dirStat.mode & 0o777).toBe(0o700);
  });

  it("hardens a pre-existing 0644 cache file back to 0600 on first write", async () => {
    const cacheDir = join(dataDir, "paseo-github-integration", "cache");
    await mkdir(cacheDir, { recursive: true });
    const file = join(cacheDir, "perm-stale.json");
    // Simulates a file an older build already wrote at `writeFile`'s
    // world-readable default mode, before this instance ever persists.
    await writeFile(file, "{}", { mode: 0o644 });
    expect((await stat(file)).mode & 0o777).toBe(0o644);

    const cache = new Cache<string>("perm-stale");
    await cache.get("k", 10_000, () => Promise.resolve("v"));

    expect((await stat(file)).mode & 0o777).toBe(0o600);
  });
});

describe("Cache.invalidate", () => {
  it("drops the entry so the next get reloads regardless of its age", async () => {
    const cache = new Cache<number>("invalidate");
    const load = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    expect(await cache.get("k", 10_000, load)).toBe(1);
    await cache.invalidate("k");
    // Still well within the TTL window; only invalidation should force a reload.
    expect(await cache.get("k", 10_000, load)).toBe(2);
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("Cache.patchAll", () => {
  it("rewrites every cached value in place without resetting its stored age", async () => {
    const cache = new Cache<{ n: number }>("patch-all");
    await cache.set("a", { n: 1 });
    await cache.set("b", { n: 10 });

    await cache.patchAll((value) => ({ n: value.n + 1 }));

    const load = vi.fn().mockResolvedValue({ n: -1 });
    // Still inside the TTL relative to the original `set` time, so the
    // patched value must come back untouched by `load`.
    vi.setSystemTime(1_000_000 + 500);
    expect(await cache.get("a", 10_000, load)).toEqual({ n: 2 });
    expect(await cache.get("b", 10_000, load)).toEqual({ n: 11 });
    expect(load).not.toHaveBeenCalled();

    // Patching must not refresh `storedAt`: once the original age crosses
    // the TTL, a get still reloads even though patchAll ran more recently.
    vi.setSystemTime(1_000_000 + 10_001);
    expect(await cache.get("a", 10_000, load)).toEqual({ n: -1 });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("does not rewrite the file when no entry changed (an updater that returns its value untouched)", async () => {
    const cache = new Cache<{ n: number }>("patch-none");
    await cache.set("a", { n: 1 });
    const file = join(dataDir, "paseo-github-integration", "cache", "patch-none.json");
    await rm(file);

    await cache.patchAll((value) => value);
    await expect(stat(file)).rejects.toThrow();

    await cache.patchAll((value) => ({ n: value.n + 1 }));
    expect(JSON.parse(await readFile(file, "utf8")).a.value).toEqual({ n: 2 });
  });
});

describe("Cache pruning", () => {
  const fileOf = async (name: string) =>
    JSON.parse(
      await readFile(join(dataDir, "paseo-github-integration", "cache", `${name}.json`), "utf8"),
    ) as Record<string, unknown>;

  it("drops an entry no caller could be served any more, the next time it writes", async () => {
    const cache = new Cache<string>("prune-old");
    await cache.get("old", 10_000, () => Promise.resolve("a"));
    vi.setSystemTime(1_000_000 + 6 * 60_000); // past the 5-minute floor
    await cache.get("new", 10_000, () => Promise.resolve("b"));
    expect(Object.keys(await fileOf("prune-old"))).toEqual(["new"]);
  });

  it("keeps an entry a caller could still be served", async () => {
    const cache = new Cache<string>("prune-young");
    await cache.get("a", 10_000, () => Promise.resolve("a"));
    vi.setSystemTime(1_000_000 + 60_000);
    await cache.get("b", 10_000, () => Promise.resolve("b"));
    expect(Object.keys(await fileOf("prune-young")).sort()).toEqual(["a", "b"]);
  });

  it("keeps entries for as long as the longest TTL it has been asked for", async () => {
    const cache = new Cache<string>("prune-long-ttl");
    const hour = 60 * 60_000;
    await cache.get("a", hour, () => Promise.resolve("a"));
    vi.setSystemTime(1_000_000 + 30 * 60_000); // older than the floor, younger than the TTL
    await cache.get("b", hour, () => Promise.resolve("b"));
    expect(Object.keys(await fileOf("prune-long-ttl")).sort()).toEqual(["a", "b"]);
    vi.setSystemTime(1_000_000 + hour + 1);
    await cache.get("c", hour, () => Promise.resolve("c"));
    expect(Object.keys(await fileOf("prune-long-ttl")).sort()).toEqual(["b", "c"]);
  });

  it("does not drop what it just hydrated before the first get has said what it needs", async () => {
    const first = new Cache<string>("prune-hydrate");
    await first.get("k", 10_000, () => Promise.resolve("v"));
    const second = new Cache<string>("prune-hydrate");
    await second.set("other", "x"); // a write before any get
    expect(Object.keys(await fileOf("prune-hydrate")).sort()).toEqual(["k", "other"]);
  });
});
