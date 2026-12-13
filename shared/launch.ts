import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import type { BoardItem } from "./board";

/**
 * Sending a card to an agent: where the workspace is cut, what the dialog
 * remembers, and the two calls that fill and fire it. Split from `board.ts`,
 * which keeps the board itself.
 */
/**
 * How the workspace is cut: on the project's own checkout, or on a fresh Paseo
 * worktree branched off it. The daemon spells these as the two `source` kinds
 * of `workspace.create`, and only a git project can be worktreed.
 */
export const IsolationSchema = z.enum(["local", "worktree"]);

export type Isolation = z.output<typeof IsolationSchema>;

/**
 * What the launch dialog was set to the last time a card was sent, so the next
 * card opens on the same agent rather than back at the daemon's defaults.
 *
 * Every field is nullable because a saved choice is a *preference*, not a
 * promise: a model that has since disappeared, or a provider that is no longer
 * installed, must fall back to what the host actually offers rather than fail
 * the send.
 */
export const LaunchDefaultsSchema = z.object({
  /** Provider id as the providers snapshot spells it, e.g. `claude`. */
  provider: z.string().nullable(),
  /** Model id within that provider. Never blank: the SDK needs `provider/model`. */
  model: z.string().nullable(),
  /** The provider's permission mode, when it has any. */
  modeId: z.string().nullable(),
  /** The model's thinking level, when it has any. */
  thinkingOptionId: z.string().nullable(),
  isolation: IsolationSchema,
});

export type LaunchDefaults = z.output<typeof LaunchDefaultsSchema>;

/**
 * Everything the launch dialog needs that only the daemon can answer: which
 * project this card belongs to, whether that project can be worktreed, and what
 * the last send was configured with.
 *
 * The provider, model, thinking and permission options are *not* here — the
 * dialog reads those from the host directly with `usePaseo().providers`, the
 * same snapshot Paseo's own composer renders, so this plugin never has to
 * mirror a provider catalogue that changes underneath it.
 */
export const sendOptions = defineRpc({
  name: "board.send-options",
  input: z.object({
    /** `owner/name`, matched against the project's GitHub remotes. */
    repository: z.string(),
    /** The card's URL, which is where the forge host comes from. */
    url: z.string(),
  }),
  output: z.object({
    project: z.object({
      id: z.string(),
      name: z.string(),
      /**
       * The checkout the workspace is cut from, and the cwd the provider
       * snapshot is resolved against — models can differ per directory.
       */
      rootPath: z.string(),
      /** False for a non-git project, where "New worktree" cannot be offered. */
      supportsWorktree: z.boolean(),
    }),
    defaults: LaunchDefaultsSchema,
  }),
});

/**
 * Hands one card to a fresh workspace and starts the conversation: the
 * repository is matched to a Paseo project on the daemon, a workspace is
 * created on that project (locally or as a worktree), an agent is created in it
 * with the chosen provider, model, thinking level and permission mode, and the
 * prompt is sent as its first message.
 *
 * The chosen configuration is saved as the next card's defaults, in the same
 * round trip — a second RPC to persist it would be a second failure mode for no
 * gain.
 */
export const sendToChat = defineRpc({
  name: "board.send-to-chat",
  input: z.object({
    /** `owner/name`, matched against the project's GitHub remote. */
    repository: z.string(),
    number: z.number().int(),
    title: z.string(),
    /** The card's URL, and the source of the forge host. */
    url: z.string(),
    /**
     * Carried for the timeline row alone, which is why they are the only two
     * `BoardItem` fields here that the launch itself never reads. The prompt is
     * a rendered template and may mention none of this; the row has to identify
     * the card whatever the template said.
     */
    author: z.string().nullable(),
    labels: z.array(z.string()),
    /** The first message, as the dialog left it — already rendered from the template. */
    prompt: z.string().min(1),
    isolation: IsolationSchema,
    provider: z.string().min(1),
    /** Required: the SDK creates agents by `provider/model` and rejects a bare provider. */
    model: z.string().min(1),
    modeId: z.string().nullable(),
    thinkingOptionId: z.string().nullable(),
  }),
  output: z.object({
    workspaceId: z.string(),
    /** What the new workspace ended up called, for the confirmation message. */
    workspaceName: z.string(),
    projectName: z.string(),
    /** The agent the prompt was sent to, so the app can open straight into it. */
    agentId: z.string(),
  }),
});

/**
 * The card that opens the transcript of an agent this board launched.
 *
 * Without it the GitHub item survives only as prose inside the rendered prompt,
 * where it is whatever the template happened to interpolate — a template that
 * mentions neither the number nor the URL leaves the agent's own transcript with
 * no way back to the card it came from. This row is a persisted timeline entry
 * appended by `sendToChatHandler`, so it is part of the agent's history rather
 * than app state, and it survives a reload, a reconnect, and a different client.
 *
 * The `kind` and `version` that key it are in `shared/timeline.ts` rather than
 * here, because the daemon writes them and this file has to stay `import
 * type`-only to the server — the same split, and the same reason, as
 * `shared/image-host.ts`. Only the client parses a row, so the schema stays.
 *
 * A row already written carries the version it was written with, so **bump the
 * version rather than change this shape**, and leave the old renderer
 * registered for as long as agents launched by an older build are readable.
 */
export const BoardTimelineItemSchema = z.object({
  /** `owner/name`, as the card displayed it. */
  repository: z.string(),
  number: z.number().int(),
  title: z.string(),
  url: z.string(),
  author: z.string().nullable(),
  labels: z.array(z.string()),
});

export type BoardTimelineItem = z.infer<typeof BoardTimelineItemSchema>;
