import { useMemo, useState } from "react";

import type { ProjectItem } from "../../shared/projects";
import { buildSearchIndex, searchIndex } from "./project-search";

/**
 * The search box's text and the project's items narrowed by it. The text is
 * the project's, not the tab's: it stays when the tab changes, and the tab
 * counts are taken from the narrowed items so they say what the list will
 * hold. It is not saved.
 */
export function useProjectSearch(items: readonly ProjectItem[]): {
  query: string;
  setQuery: (next: string) => void;
  searched: readonly ProjectItem[];
} {
  const [query, setQuery] = useState("");
  // The text is normalised once per item list, not once per keystroke: up to 5000 items.
  const index = useMemo(() => buildSearchIndex(items), [items]);
  const searched = useMemo(() => searchIndex(index, query), [index, query]);
  return { query, setQuery, searched };
}
