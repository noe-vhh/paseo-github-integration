import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Platform, StyleSheet } from "react-native";

import { boardInset, COLUMN_GAP, COLUMN_WIDTH } from "../lib/kanban-layout";

/**
 * The kanban's own styles: the scrolling board, its column headers,
 * the cells and the cards. Kept apart from `projects.styles` (already the
 * largest file here). Every colour comes from the theme; GitHub's option
 * colours are names (GRAY, YELLOW…) and would need hex values the theme does
 * not have, so a column carries no colour.
 */
export function buildKanbanStyles(theme: PluginSurfaceProps["theme"], compact: boolean) {
  const { colors } = theme;
  return StyleSheet.create({
    root: { flex: 1 },
    notices: { paddingHorizontal: compact ? 12 : 20, paddingTop: 10 },
    // On the web the lane list is the one scroller, on both axes: `overflowX: "auto"` overrides
    // react-native-web's `overflowX: hidden` for a vertical list, and React Native's types have no
    // such key, hence the untyped extra. Native has no sideways scrolling here (its list sits in
    // `nativeScroller`), and `flex: 1` there would zero the flex-basis and ignore the minWidth.
    lanes: Platform.OS === "web" ? { flex: 1, ...({ overflowX: "auto" } as object) } : { flexGrow: 1, flexShrink: 0 },
    lanesContent: { paddingHorizontal: boardInset(compact) },
    nativeScroller: { flex: 1 },
    nativeContent: { flexGrow: 1 },
    // Opaque, so the cards scrolling under the sticky header do not show through it.
    headerRow: { flexDirection: "row", gap: COLUMN_GAP, paddingVertical: 8, backgroundColor: colors.surface0 },
    // Headers and cells share their row equally (basis 0), so they line up and fill it exactly.
    columnHeader: {
      flexGrow: 1,
      flexBasis: 0,
      minWidth: COLUMN_WIDTH,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    columnTitle: {
      color: colors.foregroundMuted,
      fontSize: 12,
      fontWeight: "700",
      textTransform: "uppercase",
      flexShrink: 1,
    },
    columnCount: { color: colors.foregroundMuted, fontSize: 12 },
    lane: { paddingBottom: 10 },
    cellRow: { flexDirection: "row", gap: COLUMN_GAP, alignItems: "flex-start" },
    cell: {
      flexGrow: 1,
      flexBasis: 0,
      minWidth: COLUMN_WIDTH,
      minHeight: 40,
      gap: 6,
      padding: 6,
      borderRadius: 8,
      backgroundColor: colors.surface1,
    },
    card: {
      gap: 6,
      padding: 8,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface0,
    },
    cardSelected: { borderColor: colors.accent },
    cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
    cardNumber: { color: colors.foregroundMuted, fontSize: 12 },
    cardTitle: { color: colors.foreground, fontSize: 13, flex: 1 },
    cardMeta: { color: colors.foregroundMuted, fontSize: 12 },
    cardLabels: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
    showMore: { alignItems: "center", paddingVertical: 6 },
    showMoreLabel: { color: colors.accent, fontSize: 12, fontWeight: "600" },
  });
}

export type KanbanStyles = ReturnType<typeof buildKanbanStyles>;
