import { DEFAULT_PROJECT_ITEM_CAP } from "../../shared/project-limits";
import { errorMessage } from "../../shared/error-message";

/** Items per GraphQL page: the connection's own maximum. */
const PAGE_SIZE = 100;
/** What a page costs, with headroom: measured at 4 points for 100 items with their fields. */
const POINTS_PER_PAGE = 5;

/**
 * About how many GraphQL points walking `cap` item pages will spend, for refusing a
 * big load before it starts rather than failing partway through. A lower bound: it counts the
 * item pages for the full cap (not what is left in the project, so it can refuse a load that
 * would have fit) and not the view-filter membership walks, which add about a point per 100
 * matches per filtered view.
 */
export function estimateWalkPoints(cap: number): number {
  return Math.ceil(cap / PAGE_SIZE) * POINTS_PER_PAGE;
}

/** One page of a GraphQL connection, already reduced to what paging needs. */
export interface Page<T> {
  nodes: T[];
  hasNextPage: boolean;
  endCursor: string | null;
  /** The connection's own `totalCount`: every item, whether or not it was fetched. */
  totalCount: number;
}

export interface Collected<T> {
  nodes: T[];
  totalCount: number;
  /** More items exist than `nodes` holds, because of the cap or a failed page. */
  truncated: boolean;
  /** A later page failed or the cursor misbehaved: the result is partial, so it must not be cached. */
  interrupted: boolean;
}

/**
 * One page, tried up to twice. A page after the first fails now and then for reasons
 * that are gone a second later (a `gh` process that died, a dropped
 * connection); one retry keeps that from cutting a board short. The first
 * page is not retried: its failure is the caller's error, and often permanent
 * (no scope, no such project).
 */
async function fetchPageWithRetry<T>(
  fetchPage: (cursor: string | null) => Promise<Page<T>>,
  cursor: string | null,
): Promise<Page<T>> {
  if (cursor === null) return fetchPage(cursor);
  try {
    return await fetchPage(cursor);
  } catch {
    return fetchPage(cursor);
  }
}

/**
 * Walks a connection with `endCursor` until it has everything, hits `cap`, or
 * a page fails. The first page failing is the caller's error: there is nothing
 * to show. A later page failing keeps what was already fetched, because a
 * board of 600 of 700 items with a notice is more use than an error screen.
 * A cursor that comes back null or repeated would loop forever, so it ends the
 * walk the same way.
 */
export async function collectPages<T>(
  fetchPage: (cursor: string | null) => Promise<Page<T>>,
  cap: number = DEFAULT_PROJECT_ITEM_CAP,
  /** What is being walked, for the log line when a page fails: "project items", "view matches". */
  what: string = "project items",
): Promise<Collected<T>> {
  const nodes: T[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | null = null;
  let totalCount = 0;

  for (;;) {
    let page: Page<T>;
    try {
      page = await fetchPageWithRetry(fetchPage, cursor);
    } catch (error) {
      if (cursor === null) throw error;
      // The caller sees a partial board and a notice; the reason belongs in the log.
      console.warn(`[github-board] a page of ${what} failed: ${errorMessage(error)}`);
      return { nodes, totalCount, truncated: true, interrupted: true };
    }

    nodes.push(...page.nodes);
    totalCount = page.totalCount;

    if (nodes.length >= cap) {
      return {
        nodes: nodes.slice(0, cap),
        totalCount,
        truncated: nodes.length > cap || page.hasNextPage,
        interrupted: false,
      };
    }
    if (!page.hasNextPage) return { nodes, totalCount, truncated: false, interrupted: false };

    const next = page.endCursor;
    if (next === null || seenCursors.has(next)) {
      return { nodes, totalCount, truncated: true, interrupted: true };
    }
    seenCursors.add(next);
    cursor = next;
  }
}
