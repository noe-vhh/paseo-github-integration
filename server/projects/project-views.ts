import type { ProjectField, ProjectView } from "../../shared/projects";
import { ghGraphqlRaw, nodesOf, type GraphqlError, type GraphqlResult } from "../github/graphql";
import { DEFAULT_PROJECT_ITEM_CAP } from "../../shared/project-limits";
import { collectPages, type Page } from "./paginate";
import {
  membershipAlias,
  membershipArgs,
  PROJECT_SCHEMA_QUERY,
  projectNodeOf,
  type OwnerAlias,
} from "./project-query";
import { idOf, toProjectFields } from "./project-fields";
import { errorMessage } from "../../shared/error-message";

/** One filter per alias, and one alias per filter: more than this goes in a second call. */
const FILTERS_PER_CALL = 10;

/** A view as GitHub stores it, before its filter has been run. */
export interface RawView {
  id: string;
  number: number;
  name: string;
  layout: string;
  filter: string;
  groupByFieldIds: string[];
  columnFieldIds: string[];
  sortBy: ProjectView["sortBy"];
  visibleFieldIds: string[];
}

/** One call to GitHub's GraphQL: `gh` in production, a fake in tests. */
export type RunGraphql = (args: readonly string[]) => Promise<GraphqlResult>;

/**
 * What one filter's membership came to: the ids, or why they are unknown.
 * `transient` says whether the failure is worth another go: the call itself
 * failing (a dead `gh`, a dropped connection) is, so the answer is not cached;
 * an error GitHub pinned on the filter is not, since it fails the same way
 * every time, and refetching the whole project to see it again would only cost.
 */
export type Membership =
  | { ids: string[]; truncated: boolean; interrupted: boolean }
  | { error: string; transient: boolean };

/** The ids of the fields in a `{ nodes: [{ id }] }` connection, in order. */
function fieldIdsOf(connection: unknown): string[] {
  const ids: string[] = [];
  for (const raw of nodesOf(connection)) {
    const id = idOf(raw);
    if (id !== null) ids.push(id);
  }
  return ids;
}

/** The sort keys of a view; a direction GitHub adds later is read as ascending. */
function sortOf(connection: unknown): ProjectView["sortBy"] {
  const sort: ProjectView["sortBy"] = [];
  for (const raw of nodesOf(connection)) {
    const node = raw as { direction?: unknown; field?: unknown } | null;
    const fieldId = idOf(node?.field);
    if (fieldId !== null) sort.push({ fieldId, direction: node?.direction === "DESC" ? "DESC" : "ASC" });
  }
  return sort;
}

/** The views connection, in GitHub's own tab order; a node missing its id or number is dropped. */
export function toRawViews(connection: unknown): RawView[] {
  const views: RawView[] = [];
  for (const raw of nodesOf(connection)) {
    if (typeof raw !== "object" || raw === null) continue;
    // A GraphQL node: each field is narrowed by `typeof` below.
    const view = raw as Record<string, unknown>;
    const { id, number, name, layout, filter } = view;
    if (typeof id !== "string" || typeof number !== "number") continue;
    views.push({
      id,
      number,
      name: typeof name === "string" ? name : "",
      layout: typeof layout === "string" ? layout : "",
      filter: typeof filter === "string" ? filter : "",
      groupByFieldIds: fieldIdsOf(view.groupByFields),
      columnFieldIds: fieldIdsOf(view.verticalGroupByFields),
      sortBy: sortOf(view.sortByFields),
      visibleFieldIds: fieldIdsOf(view.fields),
    });
  }
  return views;
}

/**
 * The distinct non-blank filters to run, and which alias answers which text.
 * Two views with the same filter share one query; a blank filter means "every
 * item" and needs none.
 */
export function planMembership(views: readonly RawView[]): {
  filters: string[];
  aliasOf: Map<string, number>;
} {
  const filters: string[] = [];
  const aliasOf = new Map<string, number>();
  for (const view of views) {
    const text = view.filter.trim();
    if (text === "" || aliasOf.has(text)) continue;
    aliasOf.set(text, filters.length);
    filters.push(text);
  }
  return { filters, aliasOf };
}

function pinnedError(errors: readonly GraphqlError[], owner: OwnerAlias, alias: string): string | null {
  const match = errors.find(
    (error) =>
      Array.isArray(error.path) &&
      error.path[0] === owner &&
      error.path[1] === "projectV2" &&
      error.path[2] === alias,
  );
  return match === undefined ? null : match.message;
}

function pageOfIds(connection: unknown): Page<string> | null {
  if (typeof connection !== "object" || connection === null) return null;
  const { totalCount, pageInfo }: { totalCount?: unknown; pageInfo?: unknown } = connection;
  const info = typeof pageInfo === "object" && pageInfo !== null ? pageInfo : {};
  const { hasNextPage, endCursor }: { hasNextPage?: unknown; endCursor?: unknown } = info;
  const ids: string[] = [];
  for (const node of nodesOf(connection)) {
    const id = typeof node === "object" && node !== null ? (node as { id?: unknown }).id : undefined;
    if (typeof id === "string") ids.push(id);
  }
  return {
    nodes: ids,
    hasNextPage: hasNextPage === true,
    endCursor: typeof endCursor === "string" ? endCursor : null,
    totalCount: typeof totalCount === "number" ? totalCount : ids.length,
  };
}

/**
 * Reads `count` aliases out of one membership answer. A GraphQL error whose
 * path points at an alias is pinned on that filter alone; the NOT_FOUND GitHub
 * reports for the owner kind that did not match is nobody's and is ignored.
 */
export function readMembership(
  node: Record<string, unknown>,
  errors: readonly GraphqlError[],
  owner: OwnerAlias,
  count: number,
): Array<{ page: Page<string> } | { error: string }> {
  const entries: Array<{ page: Page<string> } | { error: string }> = [];
  for (let index = 0; index < count; index += 1) {
    const alias = membershipAlias(index);
    const page = pageOfIds(node[alias]);
    if (page !== null) entries.push({ page });
    else entries.push({ error: pinnedError(errors, owner, alias) ?? "GitHub returned no result for this filter." });
  }
  return entries;
}

async function runMembership(
  run: RunGraphql,
  owner: string,
  number: number,
  filters: readonly string[],
  after?: string,
): Promise<{ entries: Array<{ page: Page<string> } | { error: string }> }> {
  const result = await run(membershipArgs(owner, number, filters, after));
  const { node, alias } = projectNodeOf(result, owner, number);
  return { entries: readMembership(node as Record<string, unknown>, result.errors, alias, filters.length) };
}

/** One filter's whole answer: the first page already in hand, then `endCursor` until done or capped. */
async function membershipOf(
  run: RunGraphql,
  owner: string,
  number: number,
  filter: string,
  first: Page<string>,
  cap: number,
): Promise<Membership> {
  const collected = await collectPages<string>(
    async (cursor) => {
      if (cursor === null) return first;
      const { entries } = await runMembership(run, owner, number, [filter], cursor);
      const entry = entries[0];
      if (entry === undefined) throw new Error("GitHub returned no result for this filter.");
      // GitHub's own message, not a generic one: it is what the user sees and what the log says.
      if (!("page" in entry)) throw new Error(entry.error);
      return entry.page;
    },
    cap,
    "view matches",
  );
  return { ids: collected.nodes, truncated: collected.truncated, interrupted: collected.interrupted };
}

/**
 * Every filter's membership. The calls for a chunk of filters run together,
 * the chunks beside each other (a project has a handful of views, so a handful
 * of chunks); but the walks that follow a filter's first page run one after
 * another within a chunk. Fifty views that each match hundreds of items would
 * otherwise start fifty `gh` processes at once, into GitHub's concurrency limit
 * and past the 100-point floor, which every one of them checks against the same
 * stale reading.
 */
async function memberships(
  run: RunGraphql,
  owner: string,
  number: number,
  filters: readonly string[],
  cap: number,
): Promise<Membership[]> {
  const chunks: string[][] = [];
  for (let start = 0; start < filters.length; start += FILTERS_PER_CALL) {
    chunks.push(filters.slice(start, start + FILTERS_PER_CALL));
  }
  const perChunk = await Promise.all(
    chunks.map(async (chunk): Promise<Membership[]> => {
      let entries: Array<{ page: Page<string> } | { error: string }>;
      try {
        entries = (await runMembership(run, owner, number, chunk)).entries;
      } catch (error) {
        return chunk.map((): Membership => ({ error: errorMessage(error), transient: true }));
      }
      const answers: Membership[] = [];
      for (const [index, entry] of entries.entries()) {
        if ("error" in entry) {
          answers.push({ error: entry.error, transient: false });
          continue;
        }
        try {
          answers.push(await membershipOf(run, owner, number, chunk[index] ?? "", entry.page, cap));
        } catch (error) {
          answers.push({ error: errorMessage(error), transient: true });
        }
      }
      return answers;
    }),
  );
  return perChunk.flat();
}

/** A view with its filter's answer applied. `null` ids mean "every item", never "none". */
export function toProjectView(raw: RawView, membership: Membership | null): ProjectView {
  if (membership === null) return { ...raw, itemIds: null, filterError: null, matchesTruncated: false };
  if ("ids" in membership) {
    return { ...raw, itemIds: membership.ids, filterError: null, matchesTruncated: membership.truncated };
  }
  return { ...raw, itemIds: null, filterError: membership.error, matchesTruncated: false };
}

/**
 * The project's saved views with each filter's membership. It never throws:
 * the views are an addition to the items, so a failure here is reported in
 * `error` and the project still loads. `interrupted` is true when something
 * failed that is worth trying again (the views call, a call for a filter, a
 * lost page of matches), which keeps the answer out of the cache; a filter
 * GitHub rejected is not one, it is cached like any other answer.
 */
export async function loadProjectViews(
  owner: string,
  number: number,
  cap: number = DEFAULT_PROJECT_ITEM_CAP,
  run: RunGraphql = ghGraphqlRaw,
): Promise<{ views: ProjectView[]; fields: ProjectField[]; error: string | null; interrupted: boolean }> {
  try {
    const result = await run(["api", "graphql", "-f", `query=${PROJECT_SCHEMA_QUERY}`, "-f", `owner=${owner}`, "-F", `number=${number}`]);
    const { node } = projectNodeOf(result, owner, number);
    const schema = node as { views?: unknown; fields?: unknown };
    const fields = toProjectFields(schema.fields);
    const raws = toRawViews(schema.views);
    const { filters, aliasOf } = planMembership(raws);
    const answers = await memberships(run, owner, number, filters, cap);

    const views = raws.map((raw) => {
      const slot = aliasOf.get(raw.filter.trim());
      return toProjectView(raw, slot === undefined ? null : (answers[slot] ?? null));
    });
    const interrupted = answers.some((answer) => ("ids" in answer ? answer.interrupted : answer.transient));
    return { views, fields, error: null, interrupted };
  } catch (error) {
    return { views: [], fields: [], error: errorMessage(error), interrupted: true };
  }
}
