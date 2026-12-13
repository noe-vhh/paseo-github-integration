import type { z } from "zod";
import type { ItemDetails, MergeMethod, approvePullRequest, mergePullRequest } from "../../shared/item";
import { ghMutation } from "../github/graphql";
import { dropCachedItem } from "../board/cache";
import { markProjectItemMerged } from "../projects/single";
import { detailsCache, fetchItemDetails } from "./details";

const APPROVE_MUTATION = `mutation($id: ID!, $body: String!) {
  addPullRequestReview(input: { pullRequestId: $id, event: APPROVE, body: $body }) {
    pullRequestReview { state }
  }
}`;

const MERGE_MUTATION = `mutation($id: ID!, $method: PullRequestMergeMethod!) {
  mergePullRequest(input: { pullRequestId: $id, mergeMethod: $method }) {
    pullRequest { state }
  }
}`;

const MERGE_METHOD_NAMES: Record<MergeMethod, string> = {
  merge: "MERGE",
  squash: "SQUASH",
  rebase: "REBASE",
};

/**
 * Re-reads the item past the cache and stores what came back, so the panel
 * repaints from GitHub's state after the write rather than from the caller's
 * assumption about it.
 */
async function refreshDetails(id: string): Promise<ItemDetails> {
  const details = await fetchItemDetails(id);
  await detailsCache.set(id, details);
  return details;
}

export async function approveHandler({
  id,
  body,
}: z.output<typeof approvePullRequest.input>): Promise<z.input<typeof approvePullRequest.output>> {
  await ghMutation(APPROVE_MUTATION, { id, body });
  return refreshDetails(id);
}

export async function mergeHandler({
  id,
  method,
}: z.output<typeof mergePullRequest.input>): Promise<z.input<typeof mergePullRequest.output>> {
  await ghMutation(MERGE_MUTATION, { id, method: MERGE_METHOD_NAMES[method] });
  const details = await refreshDetails(id);
  await dropCachedItem(id);
  // GitHub has merged it by now; failing to tidy a project's cached copy (a full disk, say) is not
  // a failed merge, and the entry ages out in minutes. A project fetch already running when the
  // merge lands can still write the old state back for those minutes: Refresh fixes it.
  await markProjectItemMerged(id).catch((error: unknown) => {
    console.warn(`[github-board] could not mark ${id} merged in the project cache: ${String(error)}`);
  });
  return details;
}
