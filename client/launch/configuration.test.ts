import { describe, expect, it } from "vitest";
import type { ProviderChoice } from "./pickers";
import { readProviders, resolveConfiguration, type ProviderEntry } from "./configuration";

const model = (id: string, extra: Record<string, unknown> = {}) => ({ id, label: id.toUpperCase(), ...extra });

const entry = (provider: string, extra: Record<string, unknown> = {}): ProviderEntry =>
  ({ provider, label: provider, enabled: true, models: [model("m1")], modes: [], ...extra }) as unknown as ProviderEntry;

describe("readProviders", () => {
  it("keeps the host's order and fills the labels in", () => {
    const out = readProviders([entry("b"), entry("a", { label: undefined })]);
    expect(out.map((p) => p.id)).toEqual(["b", "a"]);
    expect(out[1]?.label).toBe("a");
  });

  it("drops a provider that is disabled", () => {
    expect(readProviders([entry("off", { enabled: false })])).toEqual([]);
  });

  it("drops a provider with no selectable model, because the SDK cannot launch a bare provider", () => {
    const none = entry("p", { models: [model("x", { isSelectable: false })] });
    const empty = entry("q", { models: [] });
    const missing = entry("r", { models: undefined });
    expect(readProviders([none, empty, missing])).toEqual([]);
  });

  it("keeps only the selectable models, and marks the default", () => {
    const out = readProviders([
      entry("p", { models: [model("a", { isSelectable: false }), model("b", { isDefault: true }), model("c")] }),
    ]);
    expect(out[0]?.models.map((m) => [m.id, m.isDefault])).toEqual([
      ["b", true],
      ["c", false],
    ]);
  });

  it("carries a model's thinking options and their default", () => {
    const out = readProviders([
      entry("p", {
        models: [model("a", { thinkingOptions: [{ id: "low", label: "Low" }], defaultThinkingOptionId: "low" })],
      }),
    ]);
    expect(out[0]?.models[0]?.thinkingOptions.map((t) => t.id)).toEqual(["low"]);
    expect(out[0]?.models[0]?.defaultThinkingOptionId).toBe("low");
  });
});

const choice = (id: string) => ({ id, label: id, description: null });
const modelChoice = (id: string, extra: Partial<ProviderChoice["models"][number]> = {}) => ({
  ...choice(id),
  isDefault: false,
  thinkingOptions: [],
  defaultThinkingOptionId: null,
  ...extra,
});
const provider = (id: string, extra: Partial<ProviderChoice> = {}): ProviderChoice => ({
  ...choice(id),
  models: [modelChoice("m1")],
  modes: [],
  defaultModeId: null,
  ...extra,
});
const wish = (extra: Partial<Parameters<typeof resolveConfiguration>[1]> = {}) => ({
  provider: "p",
  model: "m1",
  modeId: null,
  thinkingOptionId: null,
  ...extra,
});

describe("resolveConfiguration", () => {
  it("is null when the host offers no provider, so there is nothing to send with", () => {
    expect(resolveConfiguration([], wish())).toBeNull();
  });

  it("keeps what was asked for while the host still offers it", () => {
    const p = provider("p", {
      models: [modelChoice("m1"), modelChoice("m2", { thinkingOptions: [choice("hi"), choice("lo")] })],
      modes: [choice("plan"), choice("auto")],
    });
    expect(resolveConfiguration([p], wish({ model: "m2", thinkingOptionId: "lo", modeId: "auto" }))).toEqual({
      provider: "p",
      model: "m2",
      thinkingOptionId: "lo",
      modeId: "auto",
    });
  });

  it("falls back to the first provider when the asked-for one was uninstalled", () => {
    expect(resolveConfiguration([provider("a"), provider("b")], wish({ provider: "gone" }))?.provider).toBe("a");
  });

  it("falls back to the host's default model, then the first, when the model was renamed", () => {
    const withDefault = provider("p", { models: [modelChoice("m1"), modelChoice("m2", { isDefault: true })] });
    expect(resolveConfiguration([withDefault], wish({ model: "renamed" }))?.model).toBe("m2");
    expect(resolveConfiguration([provider("p")], wish({ model: "renamed" }))?.model).toBe("m1");
  });

  it("falls back for thinking and mode: the host's default, then the first, then none", () => {
    const p = provider("p", {
      models: [modelChoice("m1", { thinkingOptions: [choice("a"), choice("b")], defaultThinkingOptionId: "b" })],
      modes: [choice("x"), choice("y")],
      defaultModeId: "y",
    });
    const out = resolveConfiguration([p], wish({ thinkingOptionId: "stale", modeId: "stale" }));
    expect(out?.thinkingOptionId).toBe("b");
    expect(out?.modeId).toBe("y");

    const noDefaults = provider("p", {
      models: [modelChoice("m1", { thinkingOptions: [choice("a")] })],
      modes: [choice("x")],
    });
    const second = resolveConfiguration([noDefaults], wish({ thinkingOptionId: "stale", modeId: "stale" }));
    expect(second?.thinkingOptionId).toBe("a");
    expect(second?.modeId).toBe("x");

    expect(resolveConfiguration([provider("p")], wish())).toMatchObject({ thinkingOptionId: null, modeId: null });
  });
});
