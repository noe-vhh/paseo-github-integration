import type { z } from "zod";
import { withItemState } from "../../shared/project-patch";
import type { loadProject } from "../../shared/projects";
import { ghGraphqlRaw, nodesOf } from "../github/graphql";
import { Cache, DEFAULT_TTL_MS } from "../cache/cache";
import { DEFAULT_PROJECT_ITEM_CAP } from "../../shared/project-limits";
import { assertCanSpend } from "../github/rate-limit";
import { collectPages, estimateWalkPoints, type Page } from "./paginate";
import { projectCacheKey } from "./project-cache-key";
import { toProjectItems, type GhProjectV2Node } from "./project-items";
import { PROJECT_PAGE_QUERY, projectNodeOf } from "./project-query";
import { loadProjectViews } from "./project-views";

const PROJECT_TTL_MS = DEFAULT_TTL_MS;

type LoadProjectResult = z.input<typeof loadProject.output>;

/**
 * Named `project-v4`, and bumped whenever the answer's shape changes: `v2` grouped the
 * items into `columns`, `v3` had no `commentsCount`, and serving an entry of an old shape to
 * this code would show an empty project, or "0 comments", until it aged out. The old files are
 * left on disk, unread.
 */
const projectCache = new Cache<LoadProjectResult>("project-v4");

/** One `gh` call: the project's header fields and one page of its items. */
async function fetchProjectPage(
  owner: string,
  number: number,
  cursor: string | null,
): Promise<{ project: GhProjectV2Node; page: Page<unknown> }> {
  const args = [
    "api",
    "graphql",
    "-f",
    `query=${PROJECT_PAGE_QUERY}`,
    "-f",
    `owner=${owner}`,
    "-F",
    `number=${number}`,
  ];
  if (cursor !== null) args.push("-f", `after=${cursor}`);
  const { node: project } = projectNodeOf(await ghGraphqlRaw(args), owner, number);

  const items = project.items;
  const endCursor = items?.pageInfo?.endCursor;
  return {
    project,
    page: {
      nodes: nodesOf(items),
      hasNextPage: items?.pageInfo?.hasNextPage === true,
      endCursor: typeof endCursor === "string" ? endCursor : null,
      totalCount: typeof items?.totalCount === "number" ? items.totalCount : 0,
    },
  };
}

/**
 * Marks a pull request merged in every cached project answer. A merge done on
 * the board reaches the project caches through this: without it the client's
 * refetch, when its own copy goes stale, would read the old `open` state back
 * from here and the row's glyph would flip back. The entries keep their age.
 */
export async function markProjectItemMerged(contentId: string): Promise<void> {
  await projectCache.patchAll((answer) => withItemState(answer, contentId, "merged"));
}

export async function loadProjectHandler({
  owner,
  number,
  force,
  cap,
}: z.output<typeof loadProject.input>): Promise<LoadProjectResult> {
  const key = projectCacheKey(owner, number, cap);
  // A walk that lost a page, or a view whose filter could not run, returns what
  // it has, but must not be served again for the next five minutes as if it
  // were the whole project.
  let partial = false;
  return projectCache.get(
    key,
    PROJECT_TTL_MS,
    async () => {
      // Asking for more than the default is a big spend: refuse it up front
      // when the budget cannot take it, instead of failing halfway.
      if (cap > DEFAULT_PROJECT_ITEM_CAP) assertCanSpend(estimateWalkPoints(cap), `Loading ${cap} items`);
      let header: GhProjectV2Node | null = null;
      // The views and their filters do not depend on the item pages, so they
      // run beside them rather than after.
      const [collected, views] = await Promise.all([
        collectPages<unknown>(async (cursor) => {
          const { project, page } = await fetchProjectPage(owner, number, cursor);
          header ??= project;
          return page;
        }, cap),
        loadProjectViews(owner, number, cap),
      ]);
      partial = collected.interrupted || views.interrupted;
      const project: GhProjectV2Node = header ?? {};

      return {
        title: typeof project.title === "string" ? project.title : "",
        url: typeof project.url === "string" ? project.url : "",
        totalCount: collected.totalCount,
        truncated: collected.truncated,
        items: toProjectItems(collected.nodes),
        fields: views.fields,
        views: views.views,
        viewsError: views.error,
      };
    },
    { force, shouldCache: () => !partial },
  );
}
