import type { ProjectField, ProjectItem, ProjectView } from "../../shared/projects";
import {
  bucketItems,
  EMPTY_KEY,
  type Section,
  sortItems,
  isGroupable,
  placeEmpty,
} from "./project-grouping";

/** How many cards a cell shows before "Show more"; a cell can hold a hundred. */
export const CARDS_PER_CELL = 20;

export interface BoardColumn {
  key: string;
  label: string;
  /** Cards in the column across every lane. */
  total: number;
}

/** One swimlane: a row of cells, one per column and always in the columns' order. */
export interface BoardLane {
  key: string;
  label: string;
  count: number;
  cells: ProjectItem[][];
}

export interface Board {
  columns: BoardColumn[];
  lanes: BoardLane[];
  /** What the board does not reproduce, said once each. */
  notes: string[];
}

interface ColumnSpec {
  key: string;
  label: string;
}

/**
 * The columns: every option of a single select in the project's own order,
 * empty ones included, as GitHub draws them (a board with no card in Doing
 * still has a Doing column). Any other groupable field has no list of values
 * to draw from, so it gets one column per value present. "No <field>" is a
 * column only when some item lacks a value.
 */
function columnSpecs(
  field: ProjectField,
  groups: readonly { key: string; label: string }[],
  hasEmpty: boolean,
): { specs: ColumnSpec[]; note: string | null } {
  const specs: ColumnSpec[] = [];
  let note: string | null = null;
  if (field.dataType === "SINGLE_SELECT") {
    for (const option of field.options) specs.push({ key: option.id, label: option.name });
    // A value whose option was deleted from the field still has cards to show.
    for (const group of groups) if (!specs.some((spec) => spec.key === group.key)) specs.push(group);
  } else {
    specs.push(...groups);
    note = `Empty “${field.name}” columns aren't shown.`;
  }
  if (hasEmpty) {
    placeEmpty(specs, { key: EMPTY_KEY, label: `No ${field.name}` });
  }
  return { specs, note };
}

/** The lanes' items: the row field's groups, "No <field>" placed like a column, or one lane for all. */
function laneGroups(
  sorted: readonly ProjectItem[],
  laneField: ProjectField | null,
): Array<{ key: string; label: string; items: readonly ProjectItem[] }> {
  if (laneField === null) return [{ key: "", label: "", items: sorted }];
  const { groups, empty } = bucketItems(sorted, laneField);
  const lanes: Array<{ key: string; label: string; items: readonly ProjectItem[] }> = [...groups];
  if (empty.length > 0) {
    placeEmpty(lanes, { key: EMPTY_KEY, label: `No ${laneField.name}`, items: empty });
  }
  return lanes;
}

/**
 * A board view as columns by swimlanes of cards, or `null` when it cannot be
 * drawn as one (no column field, or one it cannot group by); the caller then
 * shows the list instead. Cards keep the view's own sort inside every cell.
 * The lane field is the view's row grouping when it is a different, groupable
 * field; otherwise there is one unlabelled lane.
 */
export function buildBoard(
  items: readonly ProjectItem[],
  fields: readonly ProjectField[],
  view: ProjectView,
): Board | null {
  const columnField = fields.find((field) => field.id === view.columnFieldIds[0]);
  if (columnField === undefined || !isGroupable(columnField.dataType)) return null;

  const sorted = sortItems(items, view.sortBy, fields);
  const notes = [...sorted.notes];
  const { groups, empty } = bucketItems(sorted.items, columnField);
  const { specs, note } = columnSpecs(columnField, groups, empty.length > 0);
  if (note !== null) notes.push(note);

  const columnOf = new Map<string, string>();
  for (const group of groups) for (const item of group.items) columnOf.set(item.itemId, group.key);
  for (const item of empty) columnOf.set(item.itemId, EMPTY_KEY);

  const rowId = view.groupByFieldIds[0];
  const wantsRows = rowId !== undefined && rowId !== columnField.id;
  const rowField = wantsRows ? (fields.find((field) => field.id === rowId) ?? null) : null;
  const laneField = rowField !== null && isGroupable(rowField.dataType) ? rowField : null;
  if (wantsRows && rowField === null) notes.push("This view's rows use a field that could not be read.");
  else if (rowField !== null && laneField === null) notes.push(`Rows by “${rowField.name}” aren't shown here.`);

  const lanes: BoardLane[] = laneGroups(sorted.items, laneField).map((lane) => ({
    key: lane.key,
    label: lane.label,
    count: lane.items.length,
    cells: specs.map((spec) => lane.items.filter((item) => columnOf.get(item.itemId) === spec.key)),
  }));
  const columns = specs.map((spec, at) => ({
    ...spec,
    total: lanes.reduce((sum, lane) => sum + (lane.cells[at]?.length ?? 0), 0),
  }));
  return { columns, lanes, notes };
}

/** One column as list sections, a lane each; lanes with nothing in this column are dropped. For a phone. */
export function columnSections(board: Board, columnKey: string): Section[] {
  const at = board.columns.findIndex((column) => column.key === columnKey);
  if (at === -1) return [];
  const sections: Section[] = [];
  for (const lane of board.lanes) {
    const cell = lane.cells[at] ?? [];
    if (cell.length > 0) sections.push({ key: lane.key, label: lane.label, items: [...cell] });
  }
  return sections;
}

/** The column a phone opens on: the first with cards, else the first. */
export function defaultColumn(board: Board): BoardColumn | null {
  return board.columns.find((column) => column.total > 0) ?? board.columns[0] ?? null;
}

/** What a cell shows: the first `CARDS_PER_CELL` plus whatever "Show more" added, and how many are left. */
export function cardsShown(
  cell: readonly ProjectItem[],
  extra: number,
): { cards: readonly ProjectItem[]; hidden: number } {
  const limit = CARDS_PER_CELL + extra;
  return { cards: cell.slice(0, limit), hidden: Math.max(0, cell.length - limit) };
}
