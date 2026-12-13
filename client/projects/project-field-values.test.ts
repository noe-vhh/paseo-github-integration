import { describe, expect, it } from "vitest";
import { fieldValueOf, formatFieldValue } from "./project-field-values";
import { makeField, makeItem } from "./project-test-fixtures";

describe("fieldValueOf", () => {
  it("reads built-ins by dataType, not by name", () => {
    const renamed = makeField("F_ms", "MILESTONE", "Etapa");
    const item = makeItem("a", { milestone: { id: "M1", title: "M2 Autonomous", dueOn: null } });
    expect(fieldValueOf(item, renamed)).toMatchObject({ kind: "milestone", title: "M2 Autonomous" });
    // A field *called* Milestone but of a custom type reads the item's own values, not the milestone.
    const impostor = makeField("F_x", "TEXT", "Milestone");
    expect(fieldValueOf(item, impostor)).toBeNull();
  });

  it("reads a custom value from values[field.id]; missing gives null", () => {
    const field = makeField("F_pts", "NUMBER");
    const item = makeItem("a", { values: { F_pts: { kind: "number", number: 3 } } });
    expect(fieldValueOf(item, field)).toEqual({ kind: "number", number: 3 });
    expect(fieldValueOf(makeItem("b"), field)).toBeNull();
  });

  it("treats an empty built-in as no value", () => {
    expect(fieldValueOf(makeItem("a"), makeField("F", "LABELS"))).toBeNull();
    expect(fieldValueOf(makeItem("a"), makeField("F", "ASSIGNEES"))).toBeNull();
    expect(fieldValueOf(makeItem("a"), makeField("F", "CLOSED"))).toBeNull();
    expect(fieldValueOf(makeItem("a"), makeField("F", "LINKED_PULL_REQUESTS"))).toBeNull();
  });
});

describe("formatFieldValue", () => {
  it("formats progress as completed/total and a parent from another repository with its repository", () => {
    expect(formatFieldValue({ kind: "progress", completed: 3, total: 5 }, "o/r")).toBe("3/5");
    const parent = { id: "P", number: 7, title: "Epic", url: "u", repository: "o/other" };
    expect(formatFieldValue({ kind: "parent", parent }, "o/r")).toBe("o/other#7 Epic");
    expect(formatFieldValue({ kind: "parent", parent: { ...parent, repository: "o/r" } }, "o/r")).toBe("#7 Epic");
  });

  it("lists names and label names on one line", () => {
    expect(formatFieldValue({ kind: "names", names: ["ada", "bo"] }, null)).toBe("ada, bo");
    expect(formatFieldValue({ kind: "labels", labels: [{ name: "feature", color: "" }, { name: "ui", color: "" }] }, null)).toBe("feature, ui");
  });
});
