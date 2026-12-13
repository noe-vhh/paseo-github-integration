import type { ProjectField, ProjectView } from "../../shared/projects";
import { isGroupable } from "./project-grouping";

/** A sort key as a view stores it. */
export type SortKey = ProjectView["sortBy"][number];

/**
 * What the user changed on a view for now. `undefined` keeps what the saved
 * view says; `null` clears it (no grouping, or the project's own order); a
 * value replaces it. Picking a sort field replaces the view's whole sort with
 * that one key; flipping its direction changes only the first key and keeps any
 * others. Local only: nothing is written to GitHub or saved.
 */
export interface ViewOverride {
  groupBy?: string | null | undefined;
  sort?: SortKey[] | null | undefined;
}

/** The fields a view can be grouped by: the kinds `buildSections` groups (see `isGroupable`). */
export function groupableFields(fields: readonly ProjectField[]): ProjectField[] {
  return fields.filter((field) => isGroupable(field.dataType));
}

/** The fields a view can be sorted by: everything with an order, which is all but labels. */
export function sortableFields(fields: readonly ProjectField[]): ProjectField[] {
  return fields.filter((field) => field.dataType !== "LABELS");
}

/** Whether anything differs from the saved view, for the Reset chip. */
export function isModified(override: ViewOverride | undefined): boolean {
  return override !== undefined && (override.groupBy !== undefined || override.sort !== undefined);
}

/**
 * The view with the override applied, ready for `buildSections` and
 * `buildBoard` to run unchanged. The filter, the items it lets through and
 * the visible fields are the saved view's own. On a board the group override
 * replaces the swimlanes; its columns stay the view's, because a board is
 * what its column field says.
 */
export function applyOverride(view: ProjectView, override: ViewOverride | undefined): ProjectView {
  if (override === undefined) return view;
  const groupBy =
    override.groupBy === undefined ? view.groupByFieldIds : override.groupBy === null ? [] : [override.groupBy];
  const sortBy = override.sort === undefined ? view.sortBy : (override.sort ?? []);
  return { ...view, groupByFieldIds: groupBy, sortBy };
}

/**
 * What a control says it is set to. A board's group control is its swimlanes
 * (its columns are not changed here), a table's is the grouping.
 */
export function groupLabelOf(view: ProjectView, fields: readonly ProjectField[]): string {
  const id = view.groupByFieldIds[0];
  const name = id === undefined ? undefined : fields.find((field) => field.id === id)?.name;
  return name ?? "None";
}

export function sortLabelOf(view: ProjectView, fields: readonly ProjectField[]): string {
  const key = view.sortBy[0];
  const name = key === undefined ? undefined : fields.find((field) => field.id === key.fieldId)?.name;
  return name === undefined ? "Project order" : `${name} ${key?.direction === "DESC" ? "↓" : "↑"}`;
}
