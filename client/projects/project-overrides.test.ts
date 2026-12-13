import { describe, expect, it } from "vitest";
import { buildBoard } from "./project-board";
import { buildSections } from "./project-grouping";
import { applyOverride, groupableFields, groupLabelOf, isModified, sortableFields, sortLabelOf } from "./project-overrides";
import { makeField, makeItem, makeView, withStatus } from "./project-test-fixtures";

const status = makeField("F_status", "SINGLE_SELECT", "Status", ["Backlog", "Done"]);
const milestone = makeField("F_ms", "MILESTONE", "Milestone");
const labels = makeField("F_labels", "LABELS", "Labels");
const title = makeField("F_title", "TITLE", "Title");
const fields = [title, status, milestone, labels];
const ms = (name: string) => ({ id: name, title: name, dueOn: null });
const items = [
  withStatus(makeItem("a", { milestone: ms("M2") }), status, "Backlog"),
  withStatus(makeItem("b", { milestone: ms("M3") }), status, "Done"),
];

describe("applyOverride", () => {
  it("replaces the group field and keeps the filter, the matched ids and the visible fields", () => {
    const view = makeView("v", { filter: "is:open", itemIds: ["a"], visibleFieldIds: ["F_title"], groupByFieldIds: ["F_status"] });
    const changed = applyOverride(view, { groupBy: "F_ms" });
    expect(changed).toMatchObject({ groupByFieldIds: ["F_ms"], filter: "is:open", itemIds: ["a"], visibleFieldIds: ["F_title"] });
    expect(view.groupByFieldIds).toEqual(["F_status"]);
  });

  it("None removes grouping, and no override leaves the view as it is", () => {
    const view = makeView("v", { groupByFieldIds: ["F_status"], sortBy: [{ fieldId: "F_ms", direction: "ASC" }] });
    expect(applyOverride(view, { groupBy: null, sort: null })).toMatchObject({ groupByFieldIds: [], sortBy: [] });
    expect(applyOverride(view, undefined)).toBe(view);
    expect(applyOverride(view, {})).toMatchObject({ groupByFieldIds: ["F_status"], sortBy: view.sortBy });
  });

  it("groups a table by the override through the same builder the saved view uses", () => {
    const saved = makeView("v", { groupByFieldIds: ["F_status"] });
    const byMilestone = buildSections(items, fields, applyOverride(saved, { groupBy: "F_ms" }));
    expect(byMilestone.sections.map((section) => section.label)).toEqual(["M2", "M3"]);
  });

  it("changes a board's lanes and never its columns", () => {
    const board = makeView("v", { layout: "BOARD_LAYOUT", columnFieldIds: ["F_status"] });
    const result = buildBoard(items, fields, applyOverride(board, { groupBy: "F_ms" }));
    expect(result?.columns.map((column) => column.label)).toEqual(["Backlog", "Done"]);
    expect(result?.lanes.map((lane) => lane.label)).toEqual(["M2", "M3"]);
  });

  it("keeps a saved view's later sort keys when only the first key's direction is flipped", () => {
    const saved = makeView("v", { sortBy: [{ fieldId: "F_status", direction: "ASC" }, { fieldId: "F_ms", direction: "DESC" }] });
    const flipped = applyOverride(saved, { sort: [{ fieldId: "F_status", direction: "DESC" }, ...saved.sortBy.slice(1)] });
    expect(flipped.sortBy).toEqual([{ fieldId: "F_status", direction: "DESC" }, { fieldId: "F_ms", direction: "DESC" }]);
  });

  it("sorts by the override, ascending or descending", () => {
    const view = makeView("v");
    const asc = buildSections(items, fields, applyOverride(view, { sort: [{ fieldId: "F_ms", direction: "ASC" }] }));
    const desc = buildSections(items, fields, applyOverride(view, { sort: [{ fieldId: "F_ms", direction: "DESC" }] }));
    expect(asc.sections[0]?.items.map((item) => item.itemId)).toEqual(["a", "b"]);
    expect(desc.sections[0]?.items.map((item) => item.itemId)).toEqual(["b", "a"]);
  });
});

describe("fields offered and labels", () => {
  it("does not offer a field it cannot group or sort by", () => {
    expect(groupableFields(fields).map((field) => field.id)).toEqual(["F_status", "F_ms"]);
    expect(sortableFields(fields).map((field) => field.id)).toEqual(["F_title", "F_status", "F_ms"]);
  });

  it("names what a view is currently set to", () => {
    const view = makeView("v", { groupByFieldIds: ["F_ms"], sortBy: [{ fieldId: "F_status", direction: "DESC" }] });
    expect(groupLabelOf(view, fields)).toBe("Milestone");
    expect(sortLabelOf(view, fields)).toBe("Status ↓");
    expect(groupLabelOf(makeView("w"), fields)).toBe("None");
    expect(sortLabelOf(makeView("w"), fields)).toBe("Project order");
  });

  it("knows when anything differs from the saved view", () => {
    expect(isModified(undefined)).toBe(false);
    expect(isModified({})).toBe(false);
    expect(isModified({ groupBy: null })).toBe(true);
    expect(isModified({ sort: null })).toBe(true);
  });
});
