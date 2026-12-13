import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, Text } from "react-native";

import type { ProjectsStyles } from "./projects.styles";

/**
 * One group's title row: a chevron, the label and how many items it holds.
 * Pressing it folds the group. A screen reader hears the state, not the glyph.
 */
export function ProjectGroupHeader({
  styles,
  color,
  label,
  count,
  collapsed,
  onToggle,
}: {
  styles: ProjectsStyles;
  color: string;
  label: string;
  count: number;
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: !collapsed }}
      accessibilityLabel={`${label}, ${count} items, ${collapsed ? "collapsed" : "expanded"}`}
      style={styles.groupHeader}
      onPress={onToggle}
    >
      <Icon name={collapsed ? "ChevronRight" : "ChevronDown"} size={14} color={color} />
      <Text style={styles.groupTitle} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.itemMeta}>{count}</Text>
    </Pressable>
  );
}
