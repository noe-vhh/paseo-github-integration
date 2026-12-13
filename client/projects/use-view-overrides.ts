import { useCallback, useMemo, useState } from "react";

import type { ProjectView } from "../../shared/projects";
import { applyOverride, isModified, type ViewOverride } from "./project-overrides";

/**
 * The group and sort changes made on each view for now, by view id. Held in
 * memory for the life of the open project, so switching tabs keeps each tab's
 * changes and closing the project drops them all: they are not saved, and the
 * saved view on GitHub is never touched. `effective` is the selected view with
 * its changes applied, which is what grouping, sorting and the board build from.
 */
export function useViewOverrides(view: ProjectView | null): {
  override: ViewOverride | undefined;
  effective: ProjectView | null;
  setOverride: (next: ViewOverride | undefined) => void;
} {
  const [byView, setByView] = useState<ReadonlyMap<string, ViewOverride>>(new Map());
  const id = view === null ? null : view.id;
  const override = id === null ? undefined : byView.get(id);
  const effective = useMemo(() => (view === null ? null : applyOverride(view, override)), [view, override]);

  const setOverride = useCallback(
    (next: ViewOverride | undefined) => {
      if (id === null) return;
      setByView((current) => {
        const copy = new Map(current);
        if (next === undefined || !isModified(next)) copy.delete(id);
        else copy.set(id, next);
        return copy;
      });
    },
    [id],
  );
  return { override, effective, setOverride };
}
