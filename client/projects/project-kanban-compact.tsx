import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import type { ReactElement } from "react";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import type { ProjectField } from "../../shared/projects";
import { type Board, columnSections, defaultColumn } from "./project-board";
import { ProjectItemList } from "./project-item-list";
import type { ProjectsStyles } from "./projects.styles";

/**
 * A board view on a phone-width window: one column at a time, picked with
 * chips like the view tabs. Stacking every column would be one long list in
 * which the columns stop meaning anything. Under the chips the chosen column
 * is the plain item list, its lanes as folding sections, so it is virtualised
 * and its rows are the compact ones. The chosen column is not remembered.
 */
export function ProjectKanbanCompact({
  theme,
  styles,
  board,
  shown,
  showRepository,
  collapsed,
  notice,
  onToggle,
  onOpenUrl,
}: {
  theme: PluginSurfaceProps["theme"];
  styles: ProjectsStyles;
  board: Board;
  shown: readonly ProjectField[];
  showRepository: boolean;
  collapsed: ReadonlySet<string>;
  notice: ReactElement | null;
  onToggle: (laneKey: string) => void;
  onOpenUrl: (url: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const current = board.columns.find((column) => column.key === picked) ?? defaultColumn(board);
  return (
    <View style={styles.list}>
      <View style={styles.tabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow} accessibilityRole="tablist">
          {board.columns.map((column) => {
            const selected = column.key === current?.key;
            return (
              <Pressable
                key={column.key}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={`${column.label}, ${column.total} items`}
                style={[styles.tab, selected ? styles.tabActive : null]}
                onPress={() => setPicked(column.key)}
              >
                <Text style={selected ? styles.tabLabelActive : styles.tabLabel} numberOfLines={1}>
                  {column.label}
                </Text>
                <Text style={styles.tabCount}>{column.total}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <ProjectItemList
        theme={theme}
        styles={styles}
        compact
        sections={current === null ? [] : columnSections(board, current.key)}
        shown={shown}
        showRepository={showRepository}
        collapsed={collapsed}
        header={notice}
        empty={current === null ? "" : `Nothing in ${current.label}.`}
        onToggle={onToggle}
        onOpenUrl={onOpenUrl}
      />
    </View>
  );
}
