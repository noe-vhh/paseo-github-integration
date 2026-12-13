import { describe, expect, it, vi } from "vitest";
import { createSaveQueue, type ReadyDocument } from "./save-queue";

type Doc = { n: number };

/**
 * A fake host document: revisions are counted up, a save made against any
 * revision but the current one is refused, and `publishAfter` says how many
 * ticks the host takes to show the new revision (0 = at once).
 */
function fakeHost(initial: Doc = { n: 0 }) {
  let values = initial;
  let revision = 1;
  let shownRevision = 1;
  const saved: Doc[] = [];
  const log = { refused: 0 };
  const doc = (): ReadyDocument<Doc, number> => ({
    values,
    revision: shownRevision,
    save: async (next, against) => {
      if (against !== revision) {
        log.refused += 1;
        return false;
      }
      values = next;
      revision += 1;
      saved.push(next);
      // The host publishes the new revision a moment later, like the real app's re-render.
      setTimeout(() => {
        shownRevision = revision;
      }, 0);
      return true;
    },
  });
  return { doc, saved, log, setShown: (r: number) => (shownRevision = r) };
}

describe("createSaveQueue", () => {
  it("applies a write to the values shown when its turn comes, not when it was asked", async () => {
    const host = fakeHost();
    const enqueue = createSaveQueue(host.doc, vi.fn());
    void enqueue((d) => ({ n: d.n + 1 }));
    await enqueue((d) => ({ n: d.n + 10 }));
    expect(host.saved).toEqual([{ n: 1 }, { n: 11 }]);
  });

  it("keeps two quick writes from being refused for sharing a revision", async () => {
    const host = fakeHost();
    const enqueue = createSaveQueue(host.doc, vi.fn());
    void enqueue((d) => ({ n: d.n + 1 }));
    void enqueue((d) => ({ n: d.n + 1 }));
    await enqueue((d) => ({ n: d.n + 1 }));
    expect(host.saved.at(-1)).toEqual({ n: 3 });
    expect(host.log.refused).toBe(0);
  });

  it("retries a refused write once, after a tick, and then succeeds", async () => {
    const host = fakeHost();
    host.setShown(0); // the host still shows a stale revision
    const onDropped = vi.fn();
    const enqueue = createSaveQueue(() => {
      const doc = host.doc();
      // The revision catches up before the retry.
      setTimeout(() => host.setShown(1), 0);
      return doc;
    }, onDropped);
    await enqueue((d) => ({ n: d.n + 1 }));
    expect(host.log.refused).toBe(1);
    expect(host.saved).toEqual([{ n: 1 }]);
    expect(onDropped).not.toHaveBeenCalled();
  });

  it("drops a write that is refused twice, says so, and lets the next one through", async () => {
    const host = fakeHost();
    const onDropped = vi.fn();
    let stale = true;
    const enqueue = createSaveQueue(() => {
      const doc = host.doc();
      return stale ? { ...doc, revision: 0 } : doc;
    }, onDropped);
    await enqueue((d) => ({ n: d.n + 1 }));
    expect(onDropped).toHaveBeenCalledTimes(1);
    expect(host.saved).toEqual([]);
    stale = false;
    await enqueue((d) => ({ n: d.n + 5 }));
    expect(host.saved).toEqual([{ n: 5 }]);
  });

  it("drops a write made before the document has loaded, and says so", async () => {
    const onDropped = vi.fn();
    const enqueue = createSaveQueue<Doc, number>(() => null, onDropped);
    await enqueue((d) => d);
    expect(onDropped).toHaveBeenCalledTimes(1);
  });

  it("writes once the document has loaded, if it loads before the retry", async () => {
    const host = fakeHost();
    let loaded = false;
    const onDropped = vi.fn();
    const enqueue = createSaveQueue(() => {
      const doc = loaded ? host.doc() : null;
      setTimeout(() => (loaded = true), 0);
      return doc;
    }, onDropped);
    await enqueue((d) => ({ n: d.n + 1 }));
    expect(host.saved).toEqual([{ n: 1 }]);
    expect(onDropped).not.toHaveBeenCalled();
  });

  it("does not stop writing after a save that throws", async () => {
    const host = fakeHost();
    const onDropped = vi.fn();
    let failNext = true;
    const enqueue = createSaveQueue(() => {
      const doc = host.doc();
      return {
        ...doc,
        save: async (next, against) => {
          if (failNext) throw new Error("host went away");
          return doc.save(next, against);
        },
      };
    }, onDropped);
    await enqueue((d) => ({ n: d.n + 1 }));
    expect(onDropped).toHaveBeenCalledTimes(1);
    failNext = false;
    await enqueue((d) => ({ n: d.n + 2 }));
    expect(host.saved).toEqual([{ n: 2 }]);
  });
});
