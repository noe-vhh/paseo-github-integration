import { useSettings } from "@getpaseo/plugin/client";
import { useCallback, useMemo, useRef } from "react";

import {
  forgetLastProject,
  memoryOf,
  type ProjectSettings,
  projectSettings,
  rememberProject,
  rememberView,
  rememberViewOrder,
} from "../../shared/project-settings";
import { createSaveQueue } from "./save-queue";

/** A stable empty order, so a project with none saved does not look changed on every render. */
const NO_ORDER: readonly string[] = [];

/**
 * What the Projects tab remembers, as functions. Reading waits for the
 * document (`ready`).
 *
 * Writes go through `createSaveQueue`, which says how they are ordered and what happens when one fails.
 */
export function useProjectMemory(): {
  ready: boolean;
  lastProject: { owner: string; number: number } | null;
  viewIdFor: (owner: string, number: number) => string | null;
  viewOrderFor: (owner: string, number: number) => readonly string[];
  rememberOrder: (owner: string, number: number, order: readonly string[]) => void;
  remember: (owner: string, number: number) => void;
  forget: () => void;
  rememberTab: (owner: string, number: number, viewId: string) => void;
} {
  const doc = useSettings(projectSettings);
  const values = doc.status === "ready" ? doc.values : null;
  // The latest document, for a queued write to read when its turn comes rather than when it was asked.
  const latest = useRef(doc);
  latest.current = doc;
  const enqueue = useMemo(
    () =>
      createSaveQueue<ProjectSettings, string>(
        () => (latest.current.status === "ready" ? latest.current : null),
        () => console.warn("[github-board] could not save what the Projects tab remembers"),
      ),
    [],
  );
  const save = useCallback((change: (current: ProjectSettings) => ProjectSettings) => void enqueue(change), [enqueue]);
  const now = () => new Date().toISOString();

  return {
    ready: values !== null,
    lastProject: values === null ? null : values.lastProject,
    viewIdFor: (owner, number) => (values === null ? null : memoryOf(values, owner, number).lastViewId),
    viewOrderFor: (owner, number) => (values === null ? NO_ORDER : memoryOf(values, owner, number).viewOrder),
    rememberOrder: (owner, number, order) =>
      save((current) => rememberViewOrder(current, owner, number, order, now())),
    remember: (owner, number) => save((current) => rememberProject(current, owner, number, now())),
    forget: () => save(forgetLastProject),
    rememberTab: (owner, number, viewId) => save((current) => rememberView(current, owner, number, viewId, now())),
  };
}
