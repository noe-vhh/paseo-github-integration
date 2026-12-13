import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, ScrollView, Text, View } from "react-native";

import type { ProjectView } from "../../shared/projects";
import { type MenuOption, ProjectControlMenu } from "./project-control-menu";
import type { ControlsStyles } from "./project-controls.styles";
import type { ProjectsStyles } from "./projects.styles";
import { useTabDrag } from "./use-tab-drag";
import { useState } from "react";

/** The menu's choices are these ids; a tab's own id never starts with a NUL. */
const MOVE_LEFT = "\0left";
const MOVE_RIGHT = "\0right";
const RESET = "\0reset";

/**
 * A project's saved views as a row of chips, each with how many items it
 * shows, in the order the user gave them (GitHub's until they do). Hidden for
 * a project with one view (or none): a single chip is a label for the only
 * thing there is. The row scrolls sideways, so a project with many views works
 * on a phone as on a desktop.
 *
 * Three ways to reorder, all local (the order is the plugin's own, never
 * written to GitHub): drag a chip; the Reorder menu moves the selected tab one
 * place or puts GitHub's order back, which is what a phone or a keyboard
 * uses; and each chip offers Move left / Move right as screen-reader actions.
 */
export function ProjectViewTabs({
  theme,
  styles,
  controls,
  views,
  counts,
  selectedId,
  custom,
  onSelect,
  onMove,
  onPlace,
  onReset,
}: {
  theme: PluginSurfaceProps["theme"];
  styles: ProjectsStyles;
  controls: ControlsStyles;
  /** In the order to show them. */
  views: readonly ProjectView[];
  /** Items shown per view id. */
  counts: ReadonlyMap<string, number>;
  selectedId: string | null;
  /** The user has set an order, so there is one to reset. */
  custom: boolean;
  onSelect: (id: string) => void;
  onMove: (id: string, delta: -1 | 1) => void;
  onPlace: (id: string, to: number) => void;
  onReset: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const drag = useTabDrag(
    views.map((view) => view.id),
    views.length >= 2,
    onPlace,
  );
  if (views.length < 2) return null;

  const at = views.findIndex((view) => view.id === selectedId);
  const selected = at === -1 ? null : views[at];
  const options: MenuOption[] = [];
  if (selected !== undefined && selected !== null) {
    if (at > 0) options.push({ id: MOVE_LEFT, label: `Move “${selected.name}” left` });
    if (at < views.length - 1) options.push({ id: MOVE_RIGHT, label: `Move “${selected.name}” right` });
  }
  if (custom) options.push({ id: RESET, label: "Reset to GitHub's order" });

  const choose = (id: string) => {
    setMenuOpen(false);
    if (id === RESET) onReset();
    else if (selected !== undefined && selected !== null) onMove(selected.id, id === MOVE_LEFT ? -1 : 1);
  };

  return (
    <View style={[styles.tabBar, controls.tabBarRow]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={controls.tabScroll}
        contentContainerStyle={styles.tabRow}
        accessibilityRole="tablist"
      >
        {views.map((view, position) => {
          const isSelected = view.id === selectedId;
          const count = counts.get(view.id) ?? 0;
          const dragging = drag.dragId === view.id;
          const offset = drag.offsetFor(view.id);
          // Only the moves that do something: the first tab cannot go left, nor the last right.
          const actions = [
            ...(position > 0 ? [{ name: "moveLeft", label: "Move left" }] : []),
            ...(position < views.length - 1 ? [{ name: "moveRight", label: "Move right" }] : []),
          ];
          return (
            <View
              key={view.id}
              onLayout={drag.onLayoutFor(view.id)}
              style={[dragging ? controls.tabDragging : null, offset !== 0 ? { transform: [{ translateX: offset }] } : null]}
            >
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${view.name}, ${count} items${view.filter.trim() !== "" ? ", filtered" : ""}`}
                accessibilityActions={actions}
                onAccessibilityAction={(event) => {
                  if (event.nativeEvent.actionName === "moveLeft") onMove(view.id, -1);
                  if (event.nativeEvent.actionName === "moveRight") onMove(view.id, 1);
                }}
                style={[styles.tab, isSelected ? styles.tabActive : null]}
                onPress={() => onSelect(view.id)}
              >
                {/* The drag handle, on the left. Hidden from screen readers, which have Move left / Move right. */}
                <View
                  style={controls.tabGrip}
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                  {...drag.panHandlersFor(view.id)}
                >
                  <Icon name="GripVertical" size={14} color={dragging ? theme.colors.accent : theme.colors.foregroundMuted} />
                </View>
                <Text style={isSelected ? styles.tabLabelActive : styles.tabLabel} numberOfLines={1}>
                  {view.name}
                </Text>
                <Text style={styles.tabCount}>{count}</Text>
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
      {options.length > 0 ? (
        <ProjectControlMenu
          controls={controls}
          label="Reorder"
          accessibilityLabel="Reorder the view tabs"
          modified={custom}
          open={menuOpen}
          options={options}
          selectedId=""
          alignRight
          onToggle={() => setMenuOpen(!menuOpen)}
          onSelect={choose}
        />
      ) : null}
    </View>
  );
}
