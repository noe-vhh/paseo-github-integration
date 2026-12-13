import type { ProjectItem } from "../../shared/projects";
import { normalizeAll, normalizeSearchText, parseSearchQuery, termMatches, type Haystack } from "../lib/search";

function haystackOf(item: ProjectItem): Haystack {
  return {
    title: normalizeSearchText(item.title),
    repository: normalizeSearchText(item.repository ?? ""),
    number: item.number === null ? "" : String(item.number),
    people: normalizeAll([item.author, ...item.assignees]),
    tags: normalizeAll([...item.labels.map((label) => label.name), item.milestone?.title ?? null]),
  };
}

/** The items with their text normalised, built once per item list so a keystroke only compares. */
export interface SearchIndex {
  entries: readonly { item: ProjectItem; hay: Haystack }[];
}

export function buildSearchIndex(items: readonly ProjectItem[]): SearchIndex {
  return { entries: items.map((item) => ({ item, hay: haystackOf(item) })) };
}

/**
 * The items that satisfy every word in the box. A bare word looks at the
 * title, repository, number, people (author and assignees), labels and
 * milestone; `/repo`, `#123` and `@login` narrow to one of those. The matching
 * is the board's own (`termMatches`), so both boxes read a word the same way.
 * It is case-insensitive and ignores separators, and an empty or sigil-only
 * box keeps everything.
 */
export function searchIndex(index: SearchIndex, query: string): ProjectItem[] {
  const terms = parseSearchQuery(query);
  if (terms.length === 0) return index.entries.map((entry) => entry.item);
  return index.entries
    .filter((entry) => terms.every((term) => termMatches(term, entry.hay)))
    .map((entry) => entry.item);
}

/** `searchIndex` for a one-off search, where there is no index to keep. */
export function filterProjectItems(items: readonly ProjectItem[], query: string): ProjectItem[] {
  return searchIndex(buildSearchIndex(items), query);
}

/**
 * What an empty list says: the project has nothing, the search found nothing, or the view does. A
 * box holding only a sigil searches for nothing (it keeps everything), so it is not "a search".
 */
export function emptyMessage(projectItemCount: number, query: string): string {
  if (projectItemCount === 0) return "This project has no items.";
  return parseSearchQuery(query).length === 0 ? "Nothing in this view." : `No items match “${query.trim()}” in this view.`;
}
