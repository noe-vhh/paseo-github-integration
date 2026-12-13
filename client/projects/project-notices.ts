import type { loadProject } from "../../shared/projects";
import type { z } from "zod";

type Project = z.output<typeof loadProject.output>;

/** The "Load more" button as the notice draws it. */
export interface LoadMore {
  label: string;
  busy: boolean;
  onPress: () => void;
}

/**
 * What the notice above a project's list says about the project as a whole:
 * that its views could not be read, that it was cut short ("Showing N of M"),
 * and the button to fetch more when there is more to ask for. `null` /
 * empty before the project has loaded.
 */
export function projectNotices(
  project: Project | null,
  moreStep: number | null,
  loadingMore: boolean,
  loadMore: () => void,
  loadMoreError: string | null,
): { viewsError: string | null; truncatedNote: string | null; loadMore: LoadMore | null } {
  if (project === null) return { viewsError: null, truncatedNote: null, loadMore: null };
  const truncated = project.truncated;
  // A step is never more than what is left: "Load 1000 more" with 150 to go would promise too much.
  const left = project.totalCount - project.items.length;
  const step = moreStep === null ? null : left > 0 ? Math.min(moreStep, left) : moreStep;
  const shown = `Showing ${project.items.length} of ${project.totalCount} items.`;
  return {
    viewsError: project.viewsError,
    truncatedNote: truncated ? (loadMoreError === null ? shown : `${shown} Could not load more: ${loadMoreError}`) : null,
    loadMore:
      truncated && step !== null ? { label: `Load ${step} more`, busy: loadingMore, onPress: loadMore } : null,
  };
}
