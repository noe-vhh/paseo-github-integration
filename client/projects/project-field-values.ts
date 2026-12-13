import type { ProjectField, ProjectItem } from "../../shared/projects";
import { absoluteDate } from "../lib/time";

/** A field's value on one item, reduced to the few shapes grouping, sorting and display need. */
export type FieldValue =
  | { kind: "text"; text: string }
  | { kind: "number"; number: number }
  | { kind: "date"; date: string }
  | { kind: "option"; id: string; name: string }
  | { kind: "iteration"; id: string; title: string; startDate: string }
  | { kind: "milestone"; id: string; title: string; dueOn: string | null }
  | { kind: "names"; names: readonly string[] }
  | { kind: "labels"; labels: ProjectItem["labels"] }
  | { kind: "parent"; parent: NonNullable<ProjectItem["parent"]> }
  | { kind: "progress"; completed: number; total: number }
  | { kind: "count"; count: number };

function nonEmptyNames(names: readonly string[]): FieldValue | null {
  return names.length === 0 ? null : { kind: "names", names };
}

function dateOrNull(date: string | null): FieldValue | null {
  return date === null || date === "" ? null : { kind: "date", date };
}

/** A value the project stores on the item itself (a custom field), keyed by the field's id. */
function customValue(item: ProjectItem, field: ProjectField): FieldValue | null {
  const value = item.values[field.id];
  if (value === undefined) return null;
  switch (value.kind) {
    case "single-select":
      return { kind: "option", id: value.optionId, name: value.name };
    case "iteration":
      return { kind: "iteration", id: value.iterationId, title: value.title, startDate: value.startDate };
    case "number":
      return { kind: "number", number: value.number };
    case "date":
      return dateOrNull(value.date);
    case "text":
      return value.text === "" ? null : { kind: "text", text: value.text };
  }
}

/**
 * The item's value for a field, or `null` when it has none. Built-in fields
 * are read by `dataType` from the item's own properties and never by name, so
 * a Milestone field the owner renamed "Etapa" still reads the milestone; every
 * other field is the project's own and is looked up by its id.
 */
export function fieldValueOf(item: ProjectItem, field: ProjectField): FieldValue | null {
  switch (field.dataType) {
    case "TITLE":
      return { kind: "text", text: item.title };
    case "ASSIGNEES":
      return nonEmptyNames(item.assignees);
    case "REVIEWERS":
      return nonEmptyNames(item.reviewers);
    case "LABELS":
      return item.labels.length === 0 ? null : { kind: "labels", labels: item.labels };
    case "MILESTONE":
      return item.milestone === null ? null : { kind: "milestone", ...item.milestone };
    case "REPOSITORY":
      return item.repository === null ? null : { kind: "text", text: item.repository };
    case "PARENT_ISSUE":
      return item.parent === null ? null : { kind: "parent", parent: item.parent };
    case "SUB_ISSUES_PROGRESS":
      return item.subIssues === null ? null : { kind: "progress", ...item.subIssues };
    case "LINKED_PULL_REQUESTS":
      return item.linkedPullRequests === 0 ? null : { kind: "count", count: item.linkedPullRequests };
    case "CREATED":
      return dateOrNull(item.createdAt);
    case "UPDATED":
      return dateOrNull(item.updatedAt);
    case "CLOSED":
      return dateOrNull(item.closedAt);
    default:
      return customValue(item, field);
  }
}

/** A parent issue as a short label; one from another repository says which. */
export function parentLabel(parent: NonNullable<ProjectItem["parent"]>, repository: string | null): string {
  const where = parent.repository === "" || parent.repository === repository ? "" : parent.repository;
  return `${where}#${parent.number} ${parent.title}`.trim();
}

/** The value as one line of text, for a row's cell and a screen reader. Labels show their names. */
export function formatFieldValue(value: FieldValue, repository: string | null): string {
  switch (value.kind) {
    case "text":
      return value.text;
    case "number":
      return String(value.number);
    case "date":
      return absoluteDate(value.date);
    case "option":
      return value.name;
    case "iteration":
      return value.title;
    case "milestone":
      return value.title;
    case "names":
      return value.names.join(", ");
    case "labels":
      return value.labels.map((label) => label.name).join(", ");
    case "parent":
      return parentLabel(value.parent, repository);
    case "progress":
      return `${value.completed}/${value.total}`;
    case "count":
      return String(value.count);
  }
}
