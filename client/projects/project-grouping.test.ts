import { describe, expect, it } from "vitest";
import { buildSections, EMPTY_GROUP_FIRST, sortItems } from "./project-grouping";
import { makeField, makeItem, makeView, withStatus } from "./project-test-fixtures";

const status = makeField("F_status", "SINGLE_SELECT", "Status", ["Backlog", "Doing", "Done"]);
const milestoneField = makeField("F_ms", "MILESTONE", "Milestone");
const parentField = makeField("F_parent", "PARENT_ISSUE", "Parent issue");
const labelsField = makeField("F_labels", "LABELS", "Labels");
const fields = [status, milestoneField, parentField, labelsField];

const ms = (title: string, dueOn: string | null = null) => ({ id: `M_${title}`, title, dueOn });
const labels = (sections: { label: string }[]) => sections.map((section) => section.label);
const ids = (items: { itemId: string }[]) => items.map((item) => item.itemId);

describe("buildSections", () => {
  it("orders a single select's groups by option order, not alphabetically", () => {
    const items = [withStatus(makeItem("a"), status, "Done"), withStatus(makeItem("b"), status, "Backlog"), withStatus(makeItem("c"), status, "Doing")];
    const { sections } = buildSections(items, fields, makeView("v", { groupByFieldIds: ["F_status"] }));
    expect(labels(sections)).toEqual(["Backlog", "Doing", "Done"]);
  });

  it("orders milestones by due date, undated after, then by title with numbers in numeric order", () => {
    const items = [
      makeItem("a", { milestone: ms("M10") }),
      makeItem("b", { milestone: ms("M2b Polish") }),
      makeItem("c", { milestone: ms("M2 Autonomous") }),
      makeItem("d", { milestone: ms("Dated", "2026-12-01") }),
      makeItem("e", { milestone: ms("M3") }),
    ];
    const { sections } = buildSections(items, fields, makeView("v", { groupByFieldIds: ["F_ms"] }));
    expect(labels(sections)).toEqual(["Dated", "M2 Autonomous", "M2b Polish", "M3", "M10"]);
  });

  it("labels the empty group No <field> and places it by EMPTY_GROUP_FIRST", () => {
    const items = [makeItem("a", { milestone: ms("M2") }), makeItem("b")];
    const { sections } = buildSections(items, fields, makeView("v", { groupByFieldIds: ["F_ms"] }));
    expect(labels(sections)).toEqual(EMPTY_GROUP_FIRST ? ["No Milestone", "M2"] : ["M2", "No Milestone"]);
  });

  it("keys parents by id and labels a cross-repository parent with its repository", () => {
    const parent = { id: "P1", number: 7, title: "Epic", url: "u", repository: "o/r" };
    const items = [makeItem("a", { parent }), makeItem("b", { parent }), makeItem("c", { parent: { ...parent, id: "P2", number: 9, title: "Far", repository: "o/far" } })];
    const { sections } = buildSections(items, fields, makeView("v", { groupByFieldIds: ["F_parent"] }));
    // Parents rank by repository, then issue number.
    expect(labels(sections)).toEqual(["o/far#9 Far", "#7 Epic"]);
    expect(sections.find((section) => section.label === "#7 Epic")?.items).toHaveLength(2);
  });

  it("makes each assignee combination its own group", () => {
    const assignees = makeField("F_as", "ASSIGNEES", "Assignees");
    const items = [makeItem("a", { assignees: ["ada"] }), makeItem("b", { assignees: ["ada", "bo"] }), makeItem("c", { assignees: ["ada"] })];
    const { sections } = buildSections(items, [assignees], makeView("v", { groupByFieldIds: ["F_as"] }));
    expect(labels(sections).sort()).toEqual(["ada", "ada, bo"]);
  });

  it("gives one section and a note for a field kind it does not read, such as an issue type", () => {
    const issueType = makeField("F_type", "ISSUE_TYPE", "Type");
    const result = buildSections([makeItem("a"), makeItem("b")], [issueType], makeView("v", { groupByFieldIds: ["F_type"] }));
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0]?.label).toBe("");
    expect(result.notes[0]).toContain("Type");
  });

  it("gives one section and a note for a field it cannot group by, or one it cannot find", () => {
    const items = [makeItem("a"), makeItem("b")];
    const byLabels = buildSections(items, fields, makeView("v", { groupByFieldIds: ["F_labels"] }));
    expect(byLabels.sections).toHaveLength(1);
    expect(byLabels.sections[0]?.label).toBe("");
    expect(byLabels.notes[0]).toContain("Labels");
    const missing = buildSections(items, fields, makeView("v", { groupByFieldIds: ["F_gone"] }));
    expect(missing.sections).toHaveLength(1);
    expect(missing.notes).toHaveLength(1);
  });

  it("lists a board view by its column field, falling back to its row field, with no board note", () => {
    const items = [withStatus(makeItem("a"), status, "Doing")];
    const board = makeView("v", { layout: "BOARD_LAYOUT", columnFieldIds: ["F_status"], groupByFieldIds: ["F_ms"] });
    const result = buildSections(items, fields, board);
    expect(labels(result.sections)).toEqual(["Doing"]);
    expect(result.notes).toEqual([]);
    const rowsOnly = makeView("w", { layout: "BOARD_LAYOUT", groupByFieldIds: ["F_ms"] });
    expect(labels(buildSections([makeItem("a", { milestone: ms("M2") })], fields, rowsOnly).sections)).toEqual(["M2"]);
  });

  it("returns one unlabelled section for a view with no grouping, and none for no items", () => {
    expect(buildSections([makeItem("a")], fields, makeView("v")).sections).toHaveLength(1);
    expect(buildSections([], fields, makeView("v")).sections).toEqual([]);
  });
});

describe("sortItems", () => {
  const items = [
    withStatus(makeItem("a", { milestone: ms("M3") }), status, "Done"),
    withStatus(makeItem("b", { milestone: ms("M2") }), status, "Done"),
    withStatus(makeItem("c", { milestone: ms("M2") }), status, "Backlog"),
    makeItem("d"),
  ];

  it("sorts by each key in turn: Milestone then Status, as a Tree-style view does", () => {
    const sortBy = [{ fieldId: "F_ms", direction: "ASC" as const }, { fieldId: "F_status", direction: "ASC" as const }];
    expect(ids(sortItems(items, sortBy, fields).items)).toEqual(["c", "b", "a", "d"]);
  });

  it("reverses values for DESC but keeps empty values last", () => {
    const sortBy = [{ fieldId: "F_ms", direction: "DESC" as const }];
    expect(ids(sortItems(items, sortBy, fields).items)).toEqual(["a", "b", "c", "d"]);
  });

  it("keeps the project's order for ties and for a view that does not sort", () => {
    const sortBy = [{ fieldId: "F_ms", direction: "ASC" as const }];
    expect(ids(sortItems(items, sortBy, fields).items).slice(0, 2)).toEqual(["b", "c"]);
    expect(ids(sortItems(items, [], fields).items)).toEqual(["a", "b", "c", "d"]);
  });

  it("notes a sort field it cannot find instead of failing", () => {
    const result = sortItems(items, [{ fieldId: "F_gone", direction: "ASC" }], fields);
    expect(result.notes).toHaveLength(1);
    expect(ids(result.items)).toEqual(["a", "b", "c", "d"]);
  });
});
