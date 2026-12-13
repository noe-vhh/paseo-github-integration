import type { BoardItem, ColumnId } from "../../shared/board";
import type { ProjectItem } from "../../shared/projects";

/** What the detail panel opens on: a card and the column that picks its Send-to-chat template. */
export interface DetailTarget {
  item: BoardItem;
  type: ColumnId;
}

/**
 * A project item as the detail panel wants it: the panel was written for a
 * card on the board, so a project item is dressed as one. `null` when there is
 * nothing for the panel to open: a draft note lives only in the project (no
 * page, no repository, no number), and an item missing any of those cannot be
 * fetched by `board.item`.
 *
 * The id is the content's own node id, not the project-item id, so the
 * panel's caches (`detailsCache`, comments) and the board's own copy of the
 * same issue are keyed the same way. The column picks the Send-to-chat
 * template: an issue is `issues`, a draft pull request `draft-prs`, any other
 * pull request `open-prs`. Checks, linked issues and the commit date are what
 * only the board's own search reads, so they are empty here.
 */
export function toDetailTarget(item: ProjectItem): DetailTarget | null {
  if (item.kind === "draft") return null;
  if (item.url === null || item.repository === null || item.number === null) return null;
  const type: ColumnId =
    item.kind === "issue" ? "issues" : item.state === "draft" ? "draft-prs" : "open-prs";
  return {
    type,
    item: {
      id: item.id,
      number: item.number,
      title: item.title,
      url: item.url,
      repository: item.repository,
      updatedAt: item.updatedAt,
      createdAt: item.createdAt,
      lastCommitAt: null,
      commentsCount: item.commentsCount,
      labels: item.labels.map((label) => label.name),
      author: item.author,
      detail: item.milestone === null ? null : item.milestone.title,
      owner: item.repository.split("/")[0] ?? "",
      relations: [],
      linkedIssues: [],
      checks: null,
    },
  };
}
