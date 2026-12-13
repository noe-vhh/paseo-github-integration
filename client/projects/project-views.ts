import type { ProjectItem, ProjectView } from "../../shared/projects";

/**
 * The view to show: the one the user picked, else the first, as GitHub opens
 * a project. `null` only when the project has no views at all. A picked id
 * that no longer exists (a view deleted between two refreshes) falls back the
 * same way rather than showing nothing.
 */
export function selectView(
  views: readonly ProjectView[],
  selectedId: string | null,
): ProjectView | null {
  return views.find((view) => view.id === selectedId) ?? views[0] ?? null;
}

/**
 * The items the view's filter let through, in the project's order. A view
 * with no `itemIds` (no filter, or one that could not run) passes everything:
 * showing more is the safe way to be wrong.
 */
export function itemsInView(items: readonly ProjectItem[], view: ProjectView | null): ProjectItem[] {
  if (view === null || view.itemIds === null) return [...items];
  const wanted = new Set(view.itemIds);
  return items.filter((item) => wanted.has(item.itemId));
}

/**
 * How many loaded items the view shows. Ids the filter returned for items
 * that were never fetched (a redacted item, one past the cap) do not count,
 * so the tab's number is what the list will actually hold.
 */
export function viewItemCount(items: readonly ProjectItem[], view: ProjectView | null): number {
  return itemsInView(items, view).length;
}

/** The view's own page on GitHub: the project's URL plus `/views/<number>`. */
export function viewUrl(projectUrl: string, viewNumber: number): string {
  return `${projectUrl.replace(/\/+$/, "")}/views/${viewNumber}`;
}

/** Where "Open on GitHub" goes: the selected view's page, else the project's; empty before it loads. */
export function githubUrlFor(projectUrl: string, view: ProjectView | null): string {
  if (projectUrl === "") return "";
  return view === null ? projectUrl : viewUrl(projectUrl, view.number);
}

/**
 * Why this view is not drawn as GitHub draws it, or `null` when it is a table
 * or a board (a board's own note comes from the grouping, which knows its
 * column field). A roadmap or a layout GitHub adds later cannot be drawn.
 */
export function layoutNote(layout: string): string | null {
  if (layout === "BOARD_LAYOUT" || layout === "TABLE_LAYOUT") return null;
  return layout === "ROADMAP_LAYOUT"
    ? "Roadmap views are shown here as a list."
    : "This kind of view is shown here as a list.";
}
