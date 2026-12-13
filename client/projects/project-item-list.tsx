import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import type { ReactElement } from "react";
import { SectionList, Text, View } from "react-native";

import type { ProjectField, ProjectItem } from "../../shared/projects";
import type { Section } from "./project-grouping";
import { ProjectGroupHeader } from "./project-group-header";
import { columnWidthOf, MAX_WIDE_FIELDS, ProjectItemRow } from "./project-item-row";
import type { ProjectsStyles } from "./projects.styles";

/** How many rows render before the first scroll; the list is virtualised past that. */
const INITIAL_ROWS = 30;

/** What each section carries beside its rows, for the header. */
interface SectionMeta {
  key: string;
  label: string;
  count: number;
}

/**
 * The view's sections as one virtualised list, so a project of a thousand
 * items scrolls like a short one. A collapsed section keeps its header and
 * hands the list no rows. A view with no grouping is one section with no
 * label, whose header draws nothing. The notices go in as the list's header,
 * because a virtualised list must not sit inside a `ScrollView`.
 */
export function ProjectItemList({
  theme,
  styles,
  compact,
  sections,
  shown,
  showRepository,
  collapsed,
  header,
  empty,
  onToggle,
  onOpenUrl,
}: {
  theme: PluginSurfaceProps["theme"];
  styles: ProjectsStyles;
  compact: boolean;
  sections: readonly Section[];
  /** The fields to show beside each title, in the view's order. */
  shown: readonly ProjectField[];
  showRepository: boolean;
  collapsed: ReadonlySet<string>;
  header: ReactElement | null;
  empty: string;
  onToggle: (key: string) => void;
  onOpenUrl: (url: string) => void;
}) {
  const data = sections.map((section) => ({
    key: section.key,
    label: section.label,
    count: section.items.length,
    data: collapsed.has(section.key) ? [] : section.items,
  }));
  const columns =
    !compact && shown.length > 0 ? (
      <View style={styles.columnHeader} accessibilityRole="header">
        <View style={styles.columnHeaderTitle} />
        {shown.slice(0, MAX_WIDE_FIELDS).map((field) => (
          <Text key={field.id} style={[styles.columnHeaderCell, { width: columnWidthOf(field) }]} numberOfLines={1}>
            {field.name}
          </Text>
        ))}
      </View>
    ) : null;

  return (
    <SectionList<ProjectItem, SectionMeta>
      style={styles.list}
      sections={data}
      keyExtractor={(item) => item.itemId}
      stickySectionHeadersEnabled={false}
      initialNumToRender={INITIAL_ROWS}
      contentContainerStyle={styles.listContent}
      ListHeaderComponent={
        <View style={styles.listHeader}>
          {header}
          {columns}
        </View>
      }
      ListEmptyComponent={<Text style={styles.emptyText}>{empty}</Text>}
      renderSectionHeader={({ section }) =>
        section.label === "" ? null : (
          <ProjectGroupHeader
            styles={styles}
            color={theme.colors.foregroundMuted}
            label={section.label}
            count={section.count}
            collapsed={collapsed.has(section.key)}
            onToggle={() => onToggle(section.key)}
          />
        )
      }
      renderItem={({ item }) => (
        <ProjectItemRow
          theme={theme}
          styles={styles}
          compact={compact}
          item={item}
          shown={shown}
          showRepository={showRepository}
          onOpenUrl={onOpenUrl}
        />
      )}
    />
  );
}
