import type { ProjectField, ProjectItem, ProjectView } from "../../shared/projects";

/** An issue with everything empty; a test overrides only what it is about. */
export function makeItem(itemId: string, overrides: Partial<ProjectItem> = {}): ProjectItem {
  return {
    id: `I_${itemId}`,
    itemId,
    kind: "issue",
    title: itemId,
    url: null,
    repository: "o/r",
    number: 1,
    state: "open",
    author: null,
    labels: [],
    assignees: [],
    reviewers: [],
    milestone: null,
    parent: null,
    subIssues: null,
    linkedPullRequests: 0,
    commentsCount: 0,
    createdAt: "",
    updatedAt: "",
    closedAt: null,
    values: {},
    ...overrides,
  };
}

export function makeField(id: string, dataType: string, name = id, optionNames: string[] = []): ProjectField {
  return { id, name, dataType, options: optionNames.map((option) => ({ id: `${id}:${option}`, name: option, color: "" })) };
}

/** A table view with no filter; a test sets the grouping, sort and fields it needs. */
export function makeView(id: string, overrides: Partial<ProjectView> = {}): ProjectView {
  return {
    id,
    number: 1,
    name: id,
    layout: "TABLE_LAYOUT",
    filter: "",
    itemIds: null,
    filterError: null,
    matchesTruncated: false,
    groupByFieldIds: [],
    columnFieldIds: [],
    sortBy: [],
    visibleFieldIds: [],
    ...overrides,
  };
}

/** A single-select value on an item, as the server sends it. */
export function withStatus(item: ProjectItem, field: ProjectField, option: string): ProjectItem {
  return { ...item, values: { ...item.values, [field.id]: { kind: "single-select", optionId: `${field.id}:${option}`, name: option } } };
}
