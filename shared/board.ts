import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";


/**
 * The four columns the board renders, in display order. Draft and open pull
 * requests come from a single search and are split by `isDraft`, so the column
 * id is presentation only — see `server/board/pull-requests.ts`.
 */
export const COLUMN_IDS = ["issues", "draft-prs", "open-prs", "discussions"] as const;

export type ColumnId = (typeof COLUMN_IDS)[number];

/**
 * An issue a pull request closes, as GitHub's `closingIssuesReferences` reports
 * it. The id is the same node id `gh search issues` returns, so the board can
 * match a linked issue to its card by identity rather than by number.
 */
export const LinkedIssueSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  repository: z.string(),
});

/**
 * A pull request's checks, folded to the three counts a card shows: passed,
 * failed, and still running. Skipped and cancelled checks are counted nowhere —
 * they are neither a result nor a wait — which is the same fold Paseo's own
 * workspace hover card does, so the board and the sidebar agree about a pull
 * request they both show.
 */
export const CheckSummarySchema = z.object({
  passed: z.number().int().min(0),
  failed: z.number().int().min(0),
  pending: z.number().int().min(0),
});

/**
 * How the viewer is attached to an item, and the whole reason the board can
 * show other people's work without drowning: the server runs one search per
 * relationship and unions the results, so a card carries every relationship
 * that found it and the filter bar is a client-side narrowing rather than
 * another round trip.
 *
 * `owned` is the odd one out: it means the item lives under a watched owner
 * and has no personal relationship at all, which is exactly the pile you want
 * to be able to hide.
 */
export const RELATION_IDS = [
  "author",
  "review-requested",
  "mentioned",
  "assigned",
  "owned",
] as const;

export const RelationSchema = z.enum(RELATION_IDS);

export type Relation = z.output<typeof RelationSchema>;

export const BoardItemSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  title: z.string(),
  url: z.string(),
  /** `owner/name`, the only repository form the board displays. */
  repository: z.string(),
  updatedAt: z.string(),
  /** When it was opened, for the "Recently created" ordering. */
  createdAt: z.string(),
  /**
   * The head commit's date, for the "Last commit" ordering. Null on anything
   * that is not a pull request, and on a pull request GitHub reports no commit
   * for — the ordering sends those to the end rather than guessing a date from
   * `updatedAt`, which moves on a comment and would lie about the branch.
   */
  lastCommitAt: z.string().nullable(),
  commentsCount: z.number().int(),
  labels: z.array(z.string()),
  /**
   * Who opened it, or null when GitHub reports no author because the account is
   * gone. The board queries its own repositories as well as its own work, so a
   * card is not necessarily the viewer's; the card names the author when it is
   * someone else's.
   */
  author: z.string().nullable(),
  /** Column-specific trailing detail, e.g. a discussion's category. */
  detail: z.string().nullable(),
  /** The owner half of `repository`, for the owner filter. */
  owner: z.string(),
  /**
   * Every relationship the viewer has to this item, deduplicated. Empty is
   * impossible: an item is on the board because some search matched it.
   */
  relations: z.array(RelationSchema),
  /**
   * Pull requests only, empty everywhere else. The board renders these as pills
   * on the pull request card and drops the matching cards from the Issues
   * column, so one piece of work occupies one card.
   */
  linkedIssues: z.array(LinkedIssueSchema),
  /**
   * Open pull requests only. Null wherever the board shows no pills at all: an
   * item that is not a pull request, a draft — whose CI is not yet anyone's
   * business — or a head commit nothing has ever reported a check on.
   */
  checks: CheckSummarySchema.nullable(),
});

/**
 * A label as its repository defines it. `color` is six hex digits with no `#`,
 * exactly as GitHub stores it — it is data belonging to the label, not one of
 * the plugin theme's tokens, which is why the menu is allowed to paint with it.
 */
export const RepositoryLabelSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  description: z.string().nullable(),
});

/**
 * The first message a card is sent with, one template per column — the four
 * columns are the four kinds of work the board shows, so the column id doubles
 * as the template key. It is what the launch dialog opens on; the user is free
 * to rewrite it before sending.
 *
 * Templates carry `{url}`, `{title}`, `{number}` and `{repository}`; anything
 * else in braces is left alone rather than blanked, so an unknown placeholder
 * shows up in the prompt instead of vanishing.
 */
export const PromptSetSchema = z.object({
  issues: z.string(),
  "draft-prs": z.string(),
  "open-prs": z.string(),
  discussions: z.string(),
});

export const PromptSettingsSchema = z.object({
  /** Always complete on the way out: the server fills a blank with its default. */
  byType: PromptSetSchema,
  /**
   * Keyed by Paseo project id, and partial on purpose — a type absent here, or
   * present but blank, inherits `byType`. Storing the inherited value instead
   * would freeze a copy that stops tracking the default it came from.
   *
   * Projects rather than repositories: a card can only be sent to a project in
   * the first place, and a fork's origin and upstream are two repositories but
   * one project, which should not need configuring twice.
   */
  byProject: z.record(z.string(), PromptSetSchema.partial()),
});

/** A Paseo project, as the settings view lists it to be configured. */
export const ProjectRefSchema = z.object({
  id: z.string(),
  name: z.string(),
});

export const BoardColumnSchema = z.object({
  id: z.enum(COLUMN_IDS),
  title: z.string(),
  items: z.array(BoardItemSchema),
  /**
   * Set when this column alone failed. Columns fail independently so a missing
   * `read:discussion` scope does not blank the issues and pull request columns.
   */
  error: z.string().nullable(),
});

export const BoardSchema = z.object({
  /** The concrete login every query ran against, never the `@me` alias. */
  login: z.string(),
  columns: z.array(BoardColumnSchema),
  /**
   * `owner/name` to project id, for the repositories on this board only. The
   * surface needs it to pick a template during the press gesture, and it is
   * keyed the way a card spells its repository so no host parsing is needed on
   * the client.
   */
  repositoryProjects: z.record(z.string(), z.string()),
  fetchedAt: z.string(),
});

export type ProjectRef = z.output<typeof ProjectRefSchema>;
export type PromptSet = z.output<typeof PromptSetSchema>;
export type PromptSettings = z.output<typeof PromptSettingsSchema>;
export type LinkedIssue = z.output<typeof LinkedIssueSchema>;
export type RepositoryLabel = z.output<typeof RepositoryLabelSchema>;
export type CheckSummary = z.output<typeof CheckSummarySchema>;
export type BoardItem = z.output<typeof BoardItemSchema>;
export type BoardColumn = z.output<typeof BoardColumnSchema>;
export type Board = z.output<typeof BoardSchema>;

/**
 * The exact shape GitHub itself enforces for an organisation or user login:
 * 1-39 characters, letters, digits or a hyphen, never leading, trailing or
 * doubled. Anchoring the format here — rather than accepting any string — is
 * what keeps a watched owner from smuggling another search qualifier (a
 * space, a colon) into the `user:<owner>` term `ownedBuckets` builds from it.
 */
const GITHUB_LOGIN_PATTERN = /^[a-zA-Z\d](?:[a-zA-Z\d]|-(?=[a-zA-Z\d]))*$/;

const GitHubLoginSchema = z.string().max(39).regex(GITHUB_LOGIN_PATTERN, "not a valid GitHub login");

/**
 * Bounded the same way `limit` is bounded right beside it: each entry becomes
 * its own aliased search in one GraphQL query (`ownedBuckets` on the board,
 * the `bN: organization(...)` aliases in `server/projects/list.ts`), so an
 * unbounded array here is an unbounded query, not just an unbounded loop.
 */
const WATCHED_OWNERS_MAX = 50;
const WatchedOwnersSchema = z.array(GitHubLoginSchema).max(WATCHED_OWNERS_MAX).default([]);

/** What `board.load` fetches per search bucket unless the caller says otherwise. */
export const DEFAULT_BOARD_LIMIT = 30;
/** `board.load`'s own ceiling: GitHub's `search(first:)` and the checks query both stop at 100. */
export const MAX_BOARD_LIMIT = 100;

export const loadBoard = defineRpc({
  name: "board.load",
  input: z.object({
    /** Omitted on first load: the server falls back to the saved login. */
    login: z.string().optional(),
    /**
     * The organisations and users to sweep beyond the viewer's own buckets.
     * They travel in the request rather than being read on the daemon because
     * a plugin server registers settings but never reads them: the document
     * belongs to the app, so the caller is the only side that has it.
     */
    owners: WatchedOwnersSchema,
    limit: z.number().int().min(1).max(MAX_BOARD_LIMIT).default(DEFAULT_BOARD_LIMIT),
    /** Set by the Refresh button to bypass the server's short-lived board cache. */
    force: z.boolean().default(false),
  }),
  output: BoardSchema,
});

export const saveLogin = defineRpc({
  name: "board.save-login",
  input: z.object({ login: z.string() }),
  output: z.object({ login: z.string() }),
});

/**
 * One GitHub Projects v2 board the login owns. Projects are their own object
 * on GitHub, not a field of an issue, so they are fetched on their own rather
 * than folded into the four columns: an item can sit in several projects, and
 * a project can hold drafts that are not issues at all.
 */
export const ProjectSummarySchema = z.object({
  id: z.string(),
  number: z.number().int(),
  title: z.string(),
  url: z.string(),
  shortDescription: z.string().nullable(),
  /** The login that owns the board, which is not always the queried login. */
  owner: z.string(),
  closed: z.boolean(),
  updatedAt: z.string(),
  itemCount: z.number().int().min(0),
});

export type ProjectSummary = z.output<typeof ProjectSummarySchema>;

/**
 * Projects v2 needs the `read:project` scope, which `gh auth login` does not
 * grant by default, so a token without it is the common case rather than an
 * error: `error` carries the sentence to show, and `projects` comes back
 * empty. The view says what to run instead of rendering a failure.
 */
export const listProjects = defineRpc({
  name: "board.projects",
  input: z.object({
    login: z.string().optional(),
    /** Same reason as `loadBoard.owners`: the server cannot read settings. */
    owners: WatchedOwnersSchema,
    force: z.boolean().default(false),
  }),
  output: z.object({
    projects: z.array(ProjectSummarySchema),
    error: z.string().nullable(),
    /** True when the only thing missing is the scope, so the view can say so. */
    needsScope: z.boolean(),
  }),
});

/**
 * The settings a version before 0.4.0 kept in the daemon's own file and this
 * one keeps in the host settings store. Answered once, so the app can copy
 * them across; `found: false` for a fresh install or a file already migrated.
 *
 * The daemon cannot do this itself: a settings document is written over the
 * client's RPC channel and there is no server-side equivalent, so the values
 * have to make the trip out to the app and back.
 *
 * `byType` may be partial here — an older file only stored the templates that
 * differed — and the client completes it against the defaults it owns.
 */
export const takeLegacySettings = defineRpc({
  name: "board.legacy-settings",
  input: z.object({}),
  output: z.discriminatedUnion("found", [
    z.object({ found: z.literal(false) }),
    z.object({
      found: z.literal(true),
      hiddenRepositories: z.array(z.string()).nullable(),
      prompts: PromptSettingsSchema.extend({ byType: PromptSetSchema.partial() }).nullable(),
      detailWidthFraction: z.number().min(0).max(1).nullable(),
    }),
  ]),
});

/**
 * Stamps the daemon's file as migrated and drops the legacy keys from it.
 *
 * Called only after every document has actually been written, so a failed or
 * interrupted migration is retried on the next load rather than silently
 * losing the values it was carrying.
 */
export const legacySettingsTaken = defineRpc({
  name: "board.legacy-settings-taken",
  input: z.object({}),
  output: z.object({}),
});
