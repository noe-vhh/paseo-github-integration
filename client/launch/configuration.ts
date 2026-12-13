import type { usePaseo } from "@getpaseo/plugin/client";

import type { LaunchDefaults } from "../../shared/launch";
import type { Choice, ProviderChoice } from "./pickers";

/**
 * One entry of the host's provider snapshot — every provider it knows about,
 * with the models and permission modes each one offers. Derived from the API
 * rather than imported from `@getpaseo/protocol`, because a plugin client bundle
 * may only import the host-provided modules, which `@getpaseo/protocol` is not.
 */
export type ProviderEntry = Awaited<
  ReturnType<ReturnType<typeof usePaseo>["providers"]["snapshot"]>
>["entries"][number];

/** What one agent is launched with, once every field has been checked against the host. */
export interface Configuration {
  provider: string;
  model: string;
  modeId: string | null;
  thinkingOptionId: string | null;
}

/** A configuration as it was *asked for*: any field may be missing or stale. */
export type DesiredConfiguration = Omit<LaunchDefaults, "isolation">;

export function toChoice(option: {
  id: string;
  label: string;
  description?: string | undefined;
}): Choice {
  return { id: option.id, label: option.label, description: option.description ?? null };
}

/**
 * The providers this dialog can actually launch, in the host's own order.
 *
 * A provider with no selectable model is dropped rather than shown with a
 * "Default" row: the SDK creates agents by `provider/model` and rejects a bare
 * provider, so a row that cannot name a model is a row that cannot be sent.
 * Providers that are disabled, or still discovering, simply have nothing to
 * offer yet — a snapshot update brings them in when they do.
 */
export function readProviders(entries: readonly ProviderEntry[]): ProviderChoice[] {
  const providers: ProviderChoice[] = [];
  for (const entry of entries) {
    if (entry.enabled === false) continue;
    const models = (entry.models ?? [])
      .filter((model) => model.isSelectable !== false)
      .map((model) => ({
        ...toChoice(model),
        isDefault: model.isDefault === true,
        thinkingOptions: (model.thinkingOptions ?? []).map(toChoice),
        defaultThinkingOptionId: model.defaultThinkingOptionId ?? null,
      }));
    if (models.length === 0) continue;
    providers.push({
      id: entry.provider,
      label: entry.label ?? entry.provider,
      description: entry.description ?? null,
      models,
      modes: (entry.modes ?? []).map(toChoice),
      defaultModeId: entry.defaultModeId ?? null,
    });
  }
  return providers;
}

/**
 * Settles a wish into something launchable: what was asked for where the host
 * still offers it, and the host's own default where it does not. That is what
 * lets a saved preference survive a model being renamed or a provider being
 * uninstalled, instead of failing the send.
 */
export function resolveConfiguration(
  providers: readonly ProviderChoice[],
  desired: DesiredConfiguration,
): Configuration | null {
  const provider = providers.find((entry) => entry.id === desired.provider) ?? providers[0];
  if (provider === undefined) return null;
  const model =
    provider.models.find((entry) => entry.id === desired.model) ??
    provider.models.find((entry) => entry.isDefault) ??
    provider.models[0];
  if (model === undefined) return null;
  const thinking =
    model.thinkingOptions.find((option) => option.id === desired.thinkingOptionId) ??
    model.thinkingOptions.find((option) => option.id === model.defaultThinkingOptionId) ??
    model.thinkingOptions[0];
  const mode =
    provider.modes.find((option) => option.id === desired.modeId) ??
    provider.modes.find((option) => option.id === provider.defaultModeId) ??
    provider.modes[0];
  return {
    provider: provider.id,
    model: model.id,
    thinkingOptionId: thinking?.id ?? null,
    modeId: mode?.id ?? null,
  };
}
