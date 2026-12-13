import type { ProjectField, ProjectItem, ProjectView } from "../../shared/projects";
import { type FieldValue, fieldValueOf, formatFieldValue, parentLabel } from "./project-field-values";

/**
 * Where the "No <field>" group goes. GitHub's rule here is undocumented; it is
 * placed first, as its own board does for a column with no value. One
 * constant, so a different answer is a one-line change.
 */
export const EMPTY_GROUP_FIRST = true;

/** One titled run of items. A view with no grouping is a single section with an empty label. */
export interface Section {
  key: string;
  label: string;
  items: ProjectItem[];
}

/** How a value orders and groups: a number or a string, compared numerically-aware. */
export type Rank = number | string;

interface GroupKey {
  key: string;
  label: string;
  rank: Rank;
}

export const EMPTY_KEY = "\0empty";

function compareRank(a: Rank, b: Rank): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

/** A value's place when sorting, or `null` for one that cannot be ranked (labels, say). */
function sortRankOf(value: FieldValue, field: ProjectField): Rank | null {
  switch (value.kind) {
    case "option": {
      const index = field.options.findIndex((option) => option.id === value.id);
      return index === -1 ? field.options.length : index;
    }
    case "iteration":
      return value.startDate;
    case "milestone":
      // "a" before "b" puts dated milestones first. Digits must not lead the
      // string: a numeric-aware compare would read "02026…" as the number 2026.
      return `${value.dueOn === null ? "b" : "a"}${value.dueOn ?? ""}|${value.title}`;
    case "number":
      return value.number;
    case "date":
      return value.date;
    case "text":
      return value.text;
    case "names":
      return value.names.join("\0");
    case "parent":
      return `${value.parent.repository}\0${String(value.parent.number).padStart(9, "0")}`;
    case "progress":
      return value.total === 0 ? 0 : value.completed / value.total;
    case "count":
      return value.count;
    case "labels":
      return null;
  }
}

/** The group a value belongs to, or `null` for a kind that is not grouped by (labels, progress, …). */
function groupKeyOf(value: FieldValue, field: ProjectField, repository: string | null): GroupKey | null {
  const rank = sortRankOf(value, field);
  if (rank === null || value.kind === "progress" || value.kind === "count") return null;
  switch (value.kind) {
    case "option":
      return { key: value.id, label: value.name, rank };
    case "iteration":
      return { key: value.id, label: value.title, rank };
    case "milestone":
      return { key: value.id, label: value.title, rank };
    case "parent":
      return { key: value.parent.id, label: parentLabel(value.parent, repository), rank };
    default:
      return { key: String(rank), label: formatFieldValue(value, repository), rank };
  }
}

/**
 * The field kinds a list can be grouped by: those with one value that `groupKeyOf` can rank and
 * label. Listed rather than the complement, because a kind this code has never heard of (GitHub's
 * `ISSUE_TYPE`, or one added later) has no value to read and would otherwise group every item under
 * a single "No <field>" with no note. Anything else gives one ungrouped list and a note.
 */
const GROUPABLE = new Set([
  "SINGLE_SELECT",
  "ITERATION",
  "NUMBER",
  "DATE",
  "TEXT",
  "MILESTONE",
  "REPOSITORY",
  "PARENT_ISSUE",
  "ASSIGNEES",
  "CREATED",
  "UPDATED",
  "CLOSED",
]);

export function isGroupable(dataType: string): boolean {
  return GROUPABLE.has(dataType);
}

/**
 * The field a view's list is grouped by. A board view makes its columns from
 * one field and may group rows by another; its kanban is built by
 * `buildBoard`, and this is the list it falls back to when it cannot be. The
 * field is the board's column field, or its row field when it has no column
 * field; a column field that cannot be grouped by gives one list and a note,
 * it does not fall through to the row field.
 */
function groupFieldOf(
  view: ProjectView,
  fields: readonly ProjectField[],
): { field: ProjectField | null; notes: string[] } {
  const board = view.layout === "BOARD_LAYOUT";
  const id = (board ? view.columnFieldIds[0] : undefined) ?? view.groupByFieldIds[0];
  if (id === undefined) return { field: null, notes: [] };
  const field = fields.find((each) => each.id === id) ?? null;
  if (field === null) return { field: null, notes: ["This view groups by a field that could not be read."] };
  if (!isGroupable(field.dataType)) {
    return { field: null, notes: [`Grouping by “${field.name}” isn't shown here.`] };
  }
  return { field, notes: [] };
}

/**
 * The order of a view's sort. A value a key cannot rank sorts last whichever
 * direction was asked, and equal items keep the project's own order, so the
 * result is the same every time.
 */
export function sortItems(
  items: readonly ProjectItem[],
  sortBy: ProjectView["sortBy"],
  fields: readonly ProjectField[],
): { items: ProjectItem[]; notes: string[] } {
  const keys: Array<{ field: ProjectField; sign: number }> = [];
  const notes: string[] = [];
  for (const { fieldId, direction } of sortBy) {
    const field = fields.find((each) => each.id === fieldId);
    if (field === undefined) notes.push("This view sorts by a field that could not be read.");
    else keys.push({ field, sign: direction === "DESC" ? -1 : 1 });
  }
  const ranked = items.map((item, index) => ({
    item,
    index,
    ranks: keys.map(({ field }) => {
      const value = fieldValueOf(item, field);
      return value === null ? null : sortRankOf(value, field);
    }),
  }));
  ranked.sort((a, b) => {
    for (const [at, { sign }] of keys.entries()) {
      const left = a.ranks[at] ?? null;
      const right = b.ranks[at] ?? null;
      if (left === null && right === null) continue;
      if (left === null) return 1;
      if (right === null) return -1;
      const order = compareRank(left, right);
      if (order !== 0) return order * sign;
    }
    return a.index - b.index;
  });
  return { items: ranked.map((entry) => entry.item), notes };
}

/**
 * Puts the "No <field>" entry where `EMPTY_GROUP_FIRST` says, in the list it belongs to (a list's
 * sections, a board's columns, a board's lanes): the one place that rule is written.
 */
export function placeEmpty<T>(list: T[], none: T): T[] {
  if (EMPTY_GROUP_FIRST) list.unshift(none);
  else list.push(none);
  return list;
}

/** One group of items: what they share, how it ranks, and the items in the order they came. */
interface Bucket {
  key: string;
  label: string;
  rank: Rank;
  items: ProjectItem[];
}

/**
 * Splits already-sorted items into the groups of one field, ranked, plus the
 * items with no value for it. Each group keeps the order the items came in, so
 * a view's sort survives inside every group. Shared by the list's sections and
 * the board's columns and lanes, which must group identically.
 */
export function bucketItems(
  sorted: readonly ProjectItem[],
  field: ProjectField,
): { groups: Bucket[]; empty: ProjectItem[] } {
  const byKey = new Map<string, Bucket>();
  const empty: ProjectItem[] = [];
  for (const item of sorted) {
    const value = fieldValueOf(item, field);
    const group = value === null ? null : groupKeyOf(value, field, item.repository);
    if (group === null) {
      empty.push(item);
      continue;
    }
    const existing = byKey.get(group.key);
    if (existing === undefined) byKey.set(group.key, { ...group, items: [item] });
    else existing.items.push(item);
  }
  const groups = [...byKey.values()].sort((a, b) => compareRank(a.rank, b.rank) || compareRank(a.label, b.label));
  return { groups, empty };
}

/**
 * A view's items as sections: sorted as the view sorts, then grouped by its
 * group field. Groups come in the field's own order (a single select's
 * options, a milestone's due date and title, …) with "No <field>" placed per
 * `EMPTY_GROUP_FIRST`. Only groups that hold items appear. `notes` says
 * everything about the view that this does not reproduce.
 */
export function buildSections(
  items: readonly ProjectItem[],
  fields: readonly ProjectField[],
  view: ProjectView | null,
): { sections: Section[]; notes: string[] } {
  if (view === null) return { sections: items.length === 0 ? [] : [{ key: "", label: "", items: [...items] }], notes: [] };
  const sorted = sortItems(items, view.sortBy, fields);
  const { field, notes: groupNotes } = groupFieldOf(view, fields);
  const notes = [...groupNotes, ...sorted.notes];
  if (field === null) {
    return { sections: sorted.items.length === 0 ? [] : [{ key: "", label: "", items: sorted.items }], notes };
  }

  const { groups, empty } = bucketItems(sorted.items, field);
  const sections: Section[] = groups.map(({ key, label, items: inGroup }) => ({ key, label, items: inGroup }));
  if (empty.length > 0) {
    placeEmpty(sections, { key: EMPTY_KEY, label: `No ${field.name}`, items: empty });
  }
  return { sections, notes };
}
