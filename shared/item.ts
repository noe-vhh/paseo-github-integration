import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { RepositoryLabelSchema, type BoardItem } from "./board";

/**
 * What the detail panel and the card menu ask of one item: labels, review and
 * merge, the body, comments and images. Split from `board.ts`, which keeps the
 * board itself.
 */
/**
 * Every label the repository defines, for the menu a card opens on right-click.
 * Which of them the card already carries is `BoardItem.labels`, so this is the
 * catalogue and the item is the selection.
 */
export const listLabels = defineRpc({
  name: "board.labels",
  input: z.object({ repository: z.string().min(1) }),
  output: z.object({ labels: z.array(RepositoryLabelSchema) }),
});

/**
 * Adds or removes one label, and answers with the item's labels as GitHub
 * reports them *after* the change rather than with what the caller assumed.
 * Someone else editing the same issue therefore corrects the card instead of
 * being silently overwritten by it.
 *
 * One label per call, because the menu applies each toggle as it is pressed:
 * a menu that batched until it closed would leave the user unsure whether
 * anything had happened, and a dropped press impossible to notice.
 */
export const toggleLabel = defineRpc({
  name: "board.toggle-label",
  input: z.object({
    /** The issue or pull request node id — GitHub calls the type `Labelable`. */
    itemId: z.string().min(1),
    labelId: z.string().min(1),
    /** True adds the label, false removes it. */
    add: z.boolean(),
  }),
  output: z.object({ labels: z.array(z.string()) }),
});

/**
 * How a merge lands on the base branch. The three GitHub allows, spelled the
 * way a repository's settings spell them. A repository can forbid any of them,
 * which is why `ReviewState` carries the ones it permits rather than the panel
 * assuming all three.
 */
export const MergeMethodSchema = z.enum(["merge", "squash", "rebase"]);

export type MergeMethod = z.output<typeof MergeMethodSchema>;

/**
 * Everything the panel needs to decide whether Approve and Merge are pressable,
 * answered by GitHub rather than guessed on the client. Null on anything that
 * is not a pull request.
 *
 * The two capability flags are folded here rather than left to the client
 * because each is several facts at once (who authored it, what the viewer's
 * permission on the repository is, whether the branch still merges), and a
 * client that recomputed them would drift from the server that acts on them.
 */
export const ReviewStateSchema = z.object({
  /**
   * Whether the viewer's own latest review is an approval. GitHub's
   * `reviewDecision` is not that question: it stays null on a repository that
   * requires no review, however many approvals the pull request has, so a
   * button keyed on it would still read "Approve" right after approving.
   */
  viewerHasApproved: z.boolean(),
  /**
   * GitHub refuses an approval on your own pull request, so the button says so
   * instead of offering a press that always fails.
   */
  viewerDidAuthor: z.boolean(),
  viewerCanApprove: z.boolean(),
  viewerCanMerge: z.boolean(),
  /**
   * `unknown` is GitHub still computing the merge commit, not a failure: it
   * answers that for a few seconds after a push. Refresh is what resolves it.
   */
  mergeable: z.enum(["mergeable", "conflicting", "unknown"]),
  /** The methods this repository allows, in the order the picker offers them. */
  mergeMethods: z.array(MergeMethodSchema),
});

export type ReviewState = z.output<typeof ReviewStateSchema>;

/**
 * What a card knows about itself already — title, repository, labels, author —
 * is left off this shape on purpose: the panel paints those from the card the
 * moment it opens, and this round trip only adds what the search never fetched.
 */
export const ItemDetailsSchema = z.object({
  /**
   * `open` for everything the board lists today; the rest cover an item that
   * changed on GitHub after the board was fetched, which the panel is the first
   * place to notice. A draft pull request reads `draft` rather than `open`.
   */
  state: z.enum(["open", "draft", "closed", "merged"]),
  /** Markdown, exactly as GitHub stores it. Empty when the author wrote nothing. */
  body: z.string(),
  createdAt: z.string(),
  /** Logins. Always empty for a discussion, which GitHub does not assign. */
  assignees: z.array(z.string()),
  /** Pull requests only: the branch under review and the one it targets. */
  branches: z.object({ head: z.string(), base: z.string() }).nullable(),
  /** Pull requests only: what Approve and Merge are allowed to do right now. */
  review: ReviewStateSchema.nullable(),
});

export type ItemDetails = z.output<typeof ItemDetailsSchema>;

/**
 * The body and status of one card, for the detail panel. Looked up by node id
 * rather than by repository and number because `node(id:)` needs no type
 * argument — the same id opens an issue, a pull request or a discussion — and
 * because the id is what every card already carries.
 */
export const loadItem = defineRpc({
  name: "board.item",
  input: z.object({
    id: z.string().min(1),
    /** Set by the panel's Refresh button to bypass the server's short-lived cache. */
    force: z.boolean().default(false),
  }),
  output: ItemDetailsSchema,
});

/**
 * Approves one pull request, and answers with the item as GitHub reports it
 * *after* the review. That is the contract the label toggle keeps, and for the
 * same reason: the panel repaints from the forge's answer rather than from
 * what the press assumed, so a decision someone else changed in the meantime
 * corrects the panel instead of being painted over by it.
 *
 * An empty body is an approval with no comment, which is what pressing the
 * button alone means.
 */
export const approvePullRequest = defineRpc({
  name: "board.approve",
  input: z.object({
    /** The pull request node id, the same id every card carries. */
    id: z.string().min(1),
    body: z.string().default(""),
  }),
  output: ItemDetailsSchema,
});

/**
 * Merges one pull request with the method the picker chose, and answers with
 * the refreshed item, whose `state` is then `merged`.
 *
 * The method is required rather than defaulted: a repository that forbids
 * squashing and one that forbids merge commits would otherwise land the same
 * press differently, and this is the one action here that cannot be undone.
 */
export const mergePullRequest = defineRpc({
  name: "board.merge",
  input: z.object({
    id: z.string().min(1),
    method: MergeMethodSchema,
  }),
  output: ItemDetailsSchema,
});

export const ItemCommentSchema = z.object({
  id: z.string(),
  /** Null for a deleted account, as with `BoardItem.author`. */
  author: z.string().nullable(),
  createdAt: z.string(),
  /** Markdown, as GitHub stores it. */
  body: z.string(),
  /**
   * 0 for a comment on the item, 1 for a reply to one — discussions thread
   * their comments one level deep, and the panel indents replies to say so.
   * Issue and pull request comments are always 0.
   */
  depth: z.number().int().min(0),
});

export type ItemComment = z.output<typeof ItemCommentSchema>;

/**
 * The conversation on one card, loaded on request from the bottom of the
 * detail panel rather than with the body: comments are the long tail of an
 * item, and most panels are opened to read the description.
 *
 * For a pull request this is the conversation tab only — review comments on
 * the diff are a different object and are not fetched.
 */
export const loadComments = defineRpc({
  name: "board.comments",
  input: z.object({
    id: z.string().min(1),
    /** Set by the panel's Refresh button to bypass the server's short-lived cache. */
    force: z.boolean().default(false),
  }),
  output: z.object({
    comments: z.array(ItemCommentSchema),
    /** True when GitHub has more than the page fetched; the rest are on GitHub. */
    truncated: z.boolean(),
  }),
});

/**
 * One image from a GitHub host, fetched with the daemon's `gh` token and
 * returned inline. Data URLs rather than bytes because the client renders it
 * with `Image`, which takes a URI; the size cap keeps a stray full-resolution
 * photo from becoming one very large RPC.
 */
export const loadImage = defineRpc({
  name: "board.image",
  input: z.object({ url: z.string().url() }),
  output: z.object({
    /** `data:<content-type>;base64,…`. */
    dataUrl: z.string(),
  }),
});
