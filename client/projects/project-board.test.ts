import { describe, expect, it } from "vitest";
import { buildBoard, CARDS_PER_CELL, cardsShown, columnSections, defaultColumn } from "./project-board";
import { EMPTY_GROUP_FIRST } from "./project-grouping";
import { makeField, makeItem, makeView, withStatus } from "./project-test-fixtures";

const status = makeField("F_status", "SINGLE_SELECT", "Status", ["Backlog", "Doing", "Review", "Done"]);
const milestoneField = makeField("F_ms", "MILESTONE", "Milestone");
const labelsField = makeField("F_labels", "LABELS", "Labels");
const fields = [status, milestoneField, labelsField];
const board = (overrides = {}) => makeView("v", { layout: "BOARD_LAYOUT", columnFieldIds: ["F_status"], ...overrides });
const ms = (title: string) => ({ id: `M_${title}`, title, dueOn: null });
const at = (title: string, option: string, id: string) => withStatus(makeItem(id, { milestone: ms(title) }), status, option);
const ids = (cell: { itemId: string }[] | undefined) => (cell ?? []).map((item) => item.itemId);

describe("buildBoard", () => {
  it("makes a column for every option in order, including options with no items", () => {
    const result = buildBoard([withStatus(makeItem("a"), status, "Done"), withStatus(makeItem("b"), status, "Backlog")], fields, board());
    expect(result?.columns.map((column) => [column.label, column.total])).toEqual([["Backlog", 1], ["Doing", 0], ["Review", 0], ["Done", 1]]);
  });

  it("adds a No <field> column only when an item lacks the value, placed by EMPTY_GROUP_FIRST", () => {
    const without = buildBoard([withStatus(makeItem("a"), status, "Done")], fields, board());
    expect(without?.columns.some((column) => column.label.startsWith("No "))).toBe(false);
    const withEmpty = buildBoard([withStatus(makeItem("a"), status, "Done"), makeItem("b")], fields, board());
    const labels = withEmpty?.columns.map((column) => column.label) ?? [];
    expect(labels[EMPTY_GROUP_FIRST ? 0 : labels.length - 1]).toBe("No Status");
  });

  it("gives a milestone column field one column per value present, in rank order, with a note", () => {
    const items = [makeItem("a", { milestone: ms("M3") }), makeItem("b", { milestone: ms("M2") })];
    const result = buildBoard(items, fields, makeView("v", { layout: "BOARD_LAYOUT", columnFieldIds: ["F_ms"] }));
    expect(result?.columns.map((column) => column.label)).toEqual(["M2", "M3"]);
    expect(result?.notes.join(" ")).toContain("Empty");
  });

  it("returns null when the column field is missing or cannot be grouped by", () => {
    expect(buildBoard([makeItem("a")], fields, makeView("v", { layout: "BOARD_LAYOUT" }))).toBeNull();
    expect(buildBoard([makeItem("a")], fields, makeView("v", { layout: "BOARD_LAYOUT", columnFieldIds: ["F_gone"] }))).toBeNull();
    expect(buildBoard([makeItem("a")], fields, makeView("v", { layout: "BOARD_LAYOUT", columnFieldIds: ["F_labels"] }))).toBeNull();
  });

  it("keeps the view's sort inside each cell", () => {
    const items = [at("M3", "Done", "a"), at("M2", "Done", "b"), at("M1", "Done", "c")];
    const sorted = buildBoard(items, fields, board({ sortBy: [{ fieldId: "F_ms", direction: "ASC" }] }));
    expect(ids(sorted?.lanes[0]?.cells[3])).toEqual(["c", "b", "a"]);
  });

  it("makes lanes from the row field with one cell per column, and column totals sum across lanes", () => {
    const items = [at("M2", "Backlog", "a"), at("M2", "Done", "b"), at("M3", "Backlog", "c"), makeItem("d")];
    const result = buildBoard(items, fields, board({ groupByFieldIds: ["F_ms"] }));
    const lanes = result?.lanes ?? [];
    expect(lanes.every((lane) => lane.cells.length === result?.columns.length)).toBe(true);
    expect(lanes.map((lane) => lane.label)).toEqual(EMPTY_GROUP_FIRST ? ["No Milestone", "M2", "M3"] : ["M2", "M3", "No Milestone"]);
    const backlog = result?.columns.findIndex((column) => column.label === "Backlog") ?? -1;
    expect(result?.columns[backlog]?.total).toBe(2);
    expect(lanes.find((lane) => lane.label === "M2")?.count).toBe(2);
  });

  it("uses one unlabelled lane when the row field is the column field or cannot be grouped, and says so for the latter", () => {
    const same = buildBoard([at("M2", "Done", "a")], fields, board({ groupByFieldIds: ["F_status"] }));
    expect(same?.lanes.map((lane) => lane.label)).toEqual([""]);
    const labelsRows = buildBoard([at("M2", "Done", "a")], fields, board({ groupByFieldIds: ["F_labels"] }));
    expect(labelsRows?.lanes).toHaveLength(1);
    expect(labelsRows?.notes.join(" ")).toContain("Labels");
  });

  it("keeps a column for an option the project deleted but that still has cards, after the real ones", () => {
    const result = buildBoard([withStatus(makeItem("a"), status, "Doing")], [makeField("F_status", "SINGLE_SELECT", "Status", ["Backlog", "Done"])], board());
    expect(result?.columns.map((column) => column.label)).toEqual(["Backlog", "Done", "Doing"]);
    expect(result?.columns[2]?.total).toBe(1);
  });

  it("says so when the view's row field no longer exists, instead of silently showing one lane", () => {
    const result = buildBoard([withStatus(makeItem("a"), status, "Done")], fields, board({ groupByFieldIds: ["F_gone"] }));
    expect(result?.lanes).toHaveLength(1);
    expect(result?.notes.join(" ")).toContain("could not be read");
  });

  it("draws every column even with no items", () => {
    const empty = buildBoard([], fields, board());
    expect(empty?.columns).toHaveLength(4);
    expect(empty?.lanes).toHaveLength(1);
  });
});

describe("columnSections and defaultColumnKey", () => {
  const items = [at("M2", "Backlog", "a"), at("M3", "Done", "b"), at("M2", "Done", "c")];
  const built = buildBoard(items, fields, board({ groupByFieldIds: ["F_ms"] }));

  it("gives one section per lane for a column and drops lanes empty in it", () => {
    const done = built?.columns.find((column) => column.label === "Done");
    const sections = built && done ? columnSections(built, done.key) : [];
    expect(sections.map((section) => [section.label, section.items.length])).toEqual([["M2", 1], ["M3", 1]]);
    const backlog = built?.columns.find((column) => column.label === "Backlog");
    expect(built && backlog ? columnSections(built, backlog.key).map((section) => section.label) : []).toEqual(["M2"]);
  });

  it("opens on the first column with cards, else the first", () => {
    const first = built?.columns.find((column) => column.label === "Backlog");
    expect(built && defaultColumn(built)?.key).toBe(first?.key);
    const empty = buildBoard([], fields, board());
    expect(empty && defaultColumn(empty)?.key).toBe(empty?.columns[0]?.key);
  });
});

describe("cardsShown", () => {
  it("caps a cell at CARDS_PER_CELL and reports how many are hidden, more as it grows", () => {
    const cell = Array.from({ length: CARDS_PER_CELL + 5 }, (_, index) => makeItem(`i${index}`));
    expect(cardsShown(cell, 0)).toMatchObject({ hidden: 5 });
    expect(cardsShown(cell, 0).cards).toHaveLength(CARDS_PER_CELL);
    expect(cardsShown(cell, CARDS_PER_CELL)).toMatchObject({ hidden: 0 });
    expect(cardsShown(cell.slice(0, 3), 0).hidden).toBe(0);
  });
});
