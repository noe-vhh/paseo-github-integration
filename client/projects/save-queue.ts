/** A settings document that has loaded: its values, the revision they were read at, and how to write them back. */
export interface ReadyDocument<T, R> {
  values: T;
  revision: R;
  /** Resolves to whether the host accepted the write; false means the revision was stale. */
  save: (values: T, revision: R) => Promise<boolean>;
}

/**
 * Writes to a settings document one at a time.
 *
 * A write saves the whole updated document against the revision the host
 * shows. Two writes in quick succession (open a project, then pick a tab; or
 * Move left twice) would both read the same revision and the second would be
 * refused, so they are queued: each runs after the last has finished and the
 * host has had a tick to publish its new revision, applies its change to the
 * values shown *then*, and retries once if it is still refused (another client
 * got in first). A write that still fails, or throws, is dropped with a
 * warning and the queue carries on: what is remembered is a convenience and
 * the screen already shows the user's choice.
 *
 * `getDocument` returns the latest document, or null while it has not loaded.
 */
export function createSaveQueue<T, R>(
  getDocument: () => ReadyDocument<T, R> | null,
  onDropped: () => void,
): (change: (current: T) => T) => Promise<void> {
  const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  let queue: Promise<void> = Promise.resolve();

  const attempt = async (change: (current: T) => T): Promise<boolean> => {
    const doc = getDocument();
    if (doc === null) return false;
    try {
      return await doc.save(change(doc.values), doc.revision);
    } catch {
      // A rejected save must not poison the queue: every later write chains on it.
      return false;
    }
  };

  return (change) => {
    queue = queue.then(async () => {
      let saved = await attempt(change);
      if (!saved) {
        await tick();
        saved = await attempt(change);
      }
      if (!saved) onDropped();
      await tick();
    });
    return queue;
  };
}
