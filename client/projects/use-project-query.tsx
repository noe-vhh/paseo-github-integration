import { useCallback, useEffect, useRef, useState } from "react";
import { useRpc } from "@getpaseo/plugin/client";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";

import type { z } from "zod";

import { DEFAULT_PROJECT_ITEM_CAP, nextProjectCap, PROJECT_ITEMS_CEILING } from "../../shared/project-limits";
import { withItemState } from "../../shared/project-patch";
import { loadProject } from "../../shared/projects";
import { STALE_AFTER_MS } from "../board/constants";
import { errorMessage } from "../../shared/error-message";

/**
 * One project's fetch, cached by `@tanstack/react-query` the way the board is:
 * leaving a project and coming back within `STALE_AFTER_MS` renders the last
 * answer at once instead of paging through every item again. `refresh` is the
 * Refresh button: it refetches and tells the daemon to skip its own cache too,
 * which `refetch()` alone would not.
 */
export function useProjectQuery(owner: string, number: number) {
  const fetchProject = useRpc(loadProject);
  const forceNextFetch = useRef(false);
  // How many items to ask for. Starts at the default; "Load more" raises it,
  // and closing the project resets it, since this state goes with the view.
  const [cap, setCap] = useState(DEFAULT_PROJECT_ITEM_CAP);
  // The last cap that loaded, to go back to when a bigger one fails (a refused budget, a dead `gh`):
  // without it an error would replace the whole board and Refresh would retry the same load.
  const lastGoodCap = useRef(DEFAULT_PROJECT_ITEM_CAP);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["project", owner, number, cap] as const,
    queryFn: () => {
      const force = forceNextFetch.current;
      forceNextFetch.current = false;
      return fetchProject({ owner, number, force, cap });
    },
    staleTime: STALE_AFTER_MS,
    // The items already on screen stay while a bigger load runs behind them.
    placeholderData: keepPreviousData,
  });

  const { refetch } = query;
  const failedMore = query.isError && cap > lastGoodCap.current;
  const failure = query.error === null ? null : errorMessage(query.error);

  useEffect(() => {
    if (query.isSuccess && !query.isPlaceholderData) lastGoodCap.current = cap;
  }, [query.isSuccess, query.isPlaceholderData, cap]);
  useEffect(() => {
    if (!failedMore) return;
    setLoadMoreError(failure);
    setCap(lastGoodCap.current);
  }, [failedMore, failure]);

  const refresh = useCallback(() => {
    forceNextFetch.current = true;
    return refetch();
  }, [refetch]);

  return {
    project: query.data ?? null,
    loading: query.isPending,
    refreshing: query.isFetching && !query.isPending && !query.isPlaceholderData,
    /** A bigger load is running; the previous, smaller answer is still the one shown. */
    loadingMore: query.isPlaceholderData,
    /** The step the next "Load more" takes, or `null` when the ceiling is reached. */
    moreStep: cap >= PROJECT_ITEMS_CEILING ? null : nextProjectCap(cap) - cap,
    loadMore: () => {
      setLoadMoreError(null);
      setCap(nextProjectCap);
    },
    /** Why the last "Load more" failed; the board it was asked from is still shown. */
    loadMoreError,
    // An error from a bigger load is not the board's error: it falls back to the last good cap.
    error: failedMore ? null : failure,
    refresh,
  };
}

/**
 * Marks a pull request merged in every project the client has cached, the one
 * place that knows the query key. A merge is done on the board (Projects does
 * not offer one), so a project's row would otherwise keep its open glyph until
 * Refresh or the cache aged out.
 */
export function useMarkProjectItemMerged(): (contentId: string) => void {
  const queryClient = useQueryClient();
  return useCallback(
    (contentId: string) => {
      queryClient.setQueriesData<z.output<typeof loadProject.output>>({ queryKey: ["project"] }, (current) =>
        current === undefined ? current : withItemState(current, contentId, "merged"),
      );
    },
    [queryClient],
  );
}
