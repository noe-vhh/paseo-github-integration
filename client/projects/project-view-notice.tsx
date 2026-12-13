import { Pressable, Text, View } from "react-native";

import type { ProjectView } from "../../shared/projects";
import { layoutNote } from "./project-views";
import type { ProjectsStyles } from "./projects.styles";

/**
 * The muted notes above a project's list: what the selected view filters by,
 * and every way the list is less than GitHub's own. Each note that says the
 * list is incomplete or different carries a link to the view on GitHub, where
 * it is whole. Nothing here is an error screen: the items are still shown.
 */
export function ProjectViewNotice({
  styles,
  view,
  viewsError,
  truncatedNote,
  extraNotes,
  loadMore,
  onOpenOnGitHub,
}: {
  styles: ProjectsStyles;
  view: ProjectView | null;
  viewsError: string | null;
  /** "Showing N of M items." when the whole project was not fetched, else null. */
  truncatedNote: string | null;
  /** What the grouping and sort could not reproduce, said once each. */
  extraNotes: readonly string[];
  /** The "Load more" button for a project cut short, or `null` when there is nothing more to ask for. */
  loadMore: { label: string; busy: boolean; onPress: () => void } | null;
  onOpenOnGitHub: () => void;
}) {
  const notes: string[] = [];
  if (viewsError !== null) notes.push(`Saved views could not be loaded: ${viewsError}`);
  if (truncatedNote !== null) notes.push(truncatedNote);
  notes.push(...extraNotes);
  if (view !== null) {
    if (view.filterError !== null) {
      notes.push(`This view's filter could not be applied, so every item is shown. ${view.filterError}`);
    }
    if (view.matchesTruncated) notes.push("More items match this view than were loaded, so the list may be incomplete.");
    const layout = layoutNote(view.layout);
    if (layout !== null) notes.push(layout);
  }
  const filter = view !== null ? view.filter.trim() : "";
  if (notes.length === 0 && filter === "") return null;

  return (
    <View style={styles.noticeBox}>
      {filter !== "" ? <Text style={styles.noticeMono}>Filter: {filter}</Text> : null}
      {notes.map((note) => (
        <Text key={note} style={styles.notice}>
          {note}
        </Text>
      ))}
      {notes.length > 0 || loadMore !== null ? (
        <View style={styles.noticeActions}>
          {loadMore !== null ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={loadMore.busy ? "Loading more items" : loadMore.label}
              disabled={loadMore.busy}
              onPress={loadMore.onPress}
            >
              <Text style={styles.linkLabel}>{loadMore.busy ? "Loading…" : loadMore.label}</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="link" onPress={onOpenOnGitHub}>
            <Text style={styles.linkLabel}>Open on GitHub</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
