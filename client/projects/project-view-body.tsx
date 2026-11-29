import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useMemo } from "react";

import type { ProjectField, ProjectItem, ProjectView } from "../../shared/projects";
import { buildBoard } from "../lib/project-board";
import { buildSections } from "../lib/project-grouping";
import { ProjectItemList } from "./project-item-list";
import { rowFieldsOf } from "./project-item-row";
import { ProjectKanban } from "./project-kanban";
import { ProjectKanbanCompact } from "./project-kanban-compact";
import { buildKanbanStyles } from "./project-kanban.styles";
import { ProjectViewNotice } from "./project-view-notice";
import type { ProjectsStyles } from "./projects.styles";

/**
 * What sits under the tabs: a board view as a kanban (columns by swimlanes on
 * a wide window, one column at a time on a phone), anything else, and a board
 * view that cannot be drawn as one, as the grouped list. Builds the board and
 * the list model once per view and items, and hands the notices to whichever
 * layout is drawn, so each says only what it itself does not reproduce.
 */
export function ProjectViewBody({
  theme,
  styles,
  compact,
  view,
  fields,
  items,
  showRepository,
  collapsed,
  emptyText,
  viewsError,
  truncatedNote,
  loadMore,
  onToggle,
  onOpenOnGitHub,
  onOpenUrl,
}: {
  theme: PluginSurfaceProps["theme"];
  styles: ProjectsStyles;
  compact: boolean;
  view: ProjectView | null;
  fields: readonly ProjectField[];
  /** The items the view's filter let through. */
  items: readonly ProjectItem[];
  showRepository: boolean;
  collapsed: ReadonlySet<string>;
  emptyText: string;
  viewsError: string | null;
  truncatedNote: string | null;
  loadMore: { label: string; busy: boolean; onPress: () => void } | null;
  onToggle: (groupKey: string) => void;
  onOpenOnGitHub: () => void;
  onOpenUrl: (url: string) => void;
}) {
  const kanban = useMemo(() => buildKanbanStyles(theme, compact), [theme, compact]);
  const board = useMemo(
    () => (view !== null && view.layout === "BOARD_LAYOUT" ? buildBoard(items, fields, view) : null),
    [items, fields, view],
  );
  // Only the list view needs the sections: a board is drawn from `board`, and building both would
  // sort every item twice on each change.
  const list = useMemo(() => (board === null ? buildSections(items, fields, view) : null), [board, items, fields, view]);
  const shown = useMemo(() => (view === null ? [] : rowFieldsOf(view.visibleFieldIds, fields)), [view, fields]);
  // A card leaves out the column and lane fields: where it sits already says them.
  const cardFields = useMemo(() => {
    const placed = new Set([view?.columnFieldIds[0], view?.groupByFieldIds[0]]);
    return shown.filter((field) => !placed.has(field.id));
  }, [shown, view]);

  const notice = (extraNotes: readonly string[]) => (
    <ProjectViewNotice
      styles={styles}
      view={view}
      viewsError={viewsError}
      truncatedNote={truncatedNote}
      extraNotes={extraNotes}
      loadMore={loadMore}
      onOpenOnGitHub={onOpenOnGitHub}
    />
  );

  if (board === null && list !== null) {
    return (
      <ProjectItemList
        theme={theme}
        styles={styles}
        compact={compact}
        sections={list.sections}
        shown={shown}
        showRepository={showRepository}
        collapsed={collapsed}
        header={notice(list.notes)}
        empty={emptyText}
        onToggle={onToggle}
        onOpenUrl={onOpenUrl}
      />
    );
  }
  if (board === null || list !== null) return null;
  const boardNotice = notice(items.length === 0 ? [...board.notes, emptyText] : board.notes);
  return compact ? (
    <ProjectKanbanCompact
      theme={theme}
      styles={styles}
      board={board}
      shown={shown}
      showRepository={showRepository}
      collapsed={collapsed}
      notice={boardNotice}
      onToggle={onToggle}
      onOpenUrl={onOpenUrl}
    />
  ) : (
    <ProjectKanban
      theme={theme}
      styles={styles}
      kanban={kanban}
      compact={compact}
      board={board}
      cardFields={cardFields}
      showRepository={showRepository}
      collapsed={collapsed}
      notice={boardNotice}
      onToggle={onToggle}
      onOpenUrl={onOpenUrl}
    />
  );
}
