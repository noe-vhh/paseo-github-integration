import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Text, View } from "react-native";

import type { ProjectField } from "../../shared/projects";
import type { Board, BoardLane } from "../lib/project-board";
import { BoardCell } from "./project-board-card";
import { ProjectGroupHeader } from "./project-group-header";
import type { KanbanStyles } from "./project-kanban.styles";
import type { ProjectsStyles } from "./projects.styles";

/** The column titles and counts, one header per column, sharing the row exactly as the cells do. */
export function KanbanColumnHeaders({ kanban, columns }: { kanban: KanbanStyles; columns: Board["columns"] }) {
  return (
    <View style={kanban.headerRow}>
      {columns.map((column) => (
        <View
          key={column.key}
          style={kanban.columnHeader}
          accessibilityRole="header"
          accessibilityLabel={`${column.label}, ${column.total} items`}
        >
          <Text style={kanban.columnTitle} numberOfLines={1}>
            {column.label}
          </Text>
          <Text style={kanban.columnCount}>{column.total}</Text>
        </View>
      ))}
    </View>
  );
}

/** One swimlane: its fold header (when it has a label) and a row of cells, one per column. */
export function KanbanLane({
  theme,
  styles,
  kanban,
  board,
  lane,
  collapsed,
  more,
  cardFields,
  showRepository,
  onToggle,
  onShowMore,
  onOpenUrl,
}: {
  theme: PluginSurfaceProps["theme"];
  styles: ProjectsStyles;
  kanban: KanbanStyles;
  board: Board;
  lane: BoardLane;
  collapsed: boolean;
  more: ReadonlyMap<string, number>;
  cardFields: readonly ProjectField[];
  showRepository: boolean;
  onToggle: (laneKey: string) => void;
  onShowMore: (cellKey: string) => void;
  onOpenUrl: (url: string) => void;
}) {
  return (
    <View style={kanban.lane}>
      {lane.label === "" ? null : (
        <ProjectGroupHeader
          styles={styles}
          color={theme.colors.foregroundMuted}
          label={lane.label}
          count={lane.count}
          collapsed={collapsed}
          onToggle={() => onToggle(lane.key)}
        />
      )}
      {collapsed ? null : (
        <View style={kanban.cellRow}>
          {lane.cells.map((cell, at) => {
            const column = board.columns[at];
            const cellKey = `${lane.key}\0${column?.key ?? at}`;
            return (
              <BoardCell
                key={cellKey}
                theme={theme}
                styles={styles}
                kanban={kanban}
                cell={cell}
                columnLabel={column?.label ?? ""}
                laneLabel={lane.label}
                extra={more.get(cellKey) ?? 0}
                fields={cardFields}
                showRepository={showRepository}
                onShowMore={() => onShowMore(cellKey)}
                onOpenUrl={onOpenUrl}
              />
            );
          })}
        </View>
      )}
    </View>
  );
}
