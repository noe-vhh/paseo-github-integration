import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import type { ReactElement } from "react";
import { useCallback, useMemo, useState } from "react";
import { FlatList, Platform, ScrollView, View } from "react-native";

import type { ProjectField } from "../../shared/projects";
import { boardInset, boardMinWidth } from "../lib/kanban-layout";
import { type Board, CARDS_PER_CELL } from "../lib/project-board";
import { KanbanColumnHeaders, KanbanLane } from "./project-kanban-lane";
import type { KanbanStyles } from "./project-kanban.styles";
import type { ProjectsStyles } from "./projects.styles";

/** Lanes drawn before the first scroll; the lane list is virtualised past that. */
const INITIAL_LANES = 4;
/** The lane list also scrolls sideways on the web renderer; native nests it in a horizontal scroller. */
const ONE_SCROLLER = Platform.OS === "web";

/**
 * A board view on a wide window: the column headers on top and the swimlanes
 * as a virtualised list under them, the columns side by side and lined up
 * across every lane. On the web the lane list is the only scroller, on both
 * axes, and the header row is its sticky first item, so both scrollbars sit
 * at the window's edges; native cannot scroll both axes in one view, so it
 * wraps the list in a horizontal scroller. A lane folds through its header. A
 * cell shows its first cards and grows by `CARDS_PER_CELL` per press, instead
 * of virtualising inside every cell. The notices sit above the scroller, so
 * they do not scroll sideways.
 */
export function ProjectKanban({
  theme,
  styles,
  kanban,
  compact,
  board,
  cardFields,
  showRepository,
  collapsed,
  notice,
  onToggle,
  onOpenUrl,
}: {
  theme: PluginSurfaceProps["theme"];
  styles: ProjectsStyles;
  kanban: KanbanStyles;
  compact: boolean;
  board: Board;
  cardFields: readonly ProjectField[];
  showRepository: boolean;
  collapsed: ReadonlySet<string>;
  notice: ReactElement | null;
  onToggle: (laneKey: string) => void;
  onOpenUrl: (url: string) => void;
}) {
  // How many extra cards each cell has been asked for, by lane and column. Kept here, not in the
  // lane, so it survives the list unmounting a lane that scrolled away. The body is mounted per
  // view, so this starts over when the tab changes.
  const [more, setMore] = useState<ReadonlyMap<string, number>>(new Map());
  const showMore = useCallback(
    (cellKey: string) => setMore((current) => new Map(current).set(cellKey, (current.get(cellKey) ?? 0) + CARDS_PER_CELL)),
    [],
  );
  const minWidth = boardMinWidth(board.columns.length, boardInset(compact));
  // The header is a list item so it can stick; it must be one element, so it is built once.
  const headers = useMemo(() => <KanbanColumnHeaders kanban={kanban} columns={board.columns} />, [kanban, board.columns]);

  const lanes = (
    <FlatList
      data={board.lanes}
      keyExtractor={(lane) => lane.key}
      initialNumToRender={INITIAL_LANES}
      style={ONE_SCROLLER ? kanban.lanes : [kanban.lanes, { minWidth }]}
      contentContainerStyle={ONE_SCROLLER ? [kanban.lanesContent, { minWidth }] : kanban.lanesContent}
      ListHeaderComponent={headers}
      stickyHeaderIndices={[0]}
      renderItem={({ item: lane }) => (
        <KanbanLane
          theme={theme}
          styles={styles}
          kanban={kanban}
          board={board}
          lane={lane}
          collapsed={collapsed.has(lane.key)}
          more={more}
          cardFields={cardFields}
          showRepository={showRepository}
          onToggle={onToggle}
          onShowMore={showMore}
          onOpenUrl={onOpenUrl}
        />
      )}
    />
  );

  return (
    <View style={kanban.root}>
      <View style={kanban.notices}>{notice}</View>
      {ONE_SCROLLER ? (
        lanes
      ) : (
        <ScrollView horizontal style={kanban.nativeScroller} contentContainerStyle={kanban.nativeContent}>
          {lanes}
        </ScrollView>
      )}
    </View>
  );
}
