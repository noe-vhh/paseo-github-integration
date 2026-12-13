import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";

import type { ProjectField, ProjectItem } from "../../shared/projects";
import { fieldValueOf, formatFieldValue } from "../lib/project-field-values";
import { useItemOpen } from "./project-open-context";
import type { ProjectsStyles } from "./projects.styles";

type ThemeColors = PluginSurfaceProps["theme"]["colors"];

/** The most fields a row shows beside the title on a wide window; a row is a line, not a form. */
export const MAX_WIDE_FIELDS = 4;
/** Most label chips on a row (in the labels cell, or under the title on a compact one); the rest are counted. */
export const MAX_LABEL_CHIPS = 3;
/** A cell's width unless its field needs more room. */
const CELL_WIDTH = 120;
/** Fields whose values are long (a row of chips, a milestone name) get a wider column. */
const WIDE_CELLS: Readonly<Record<string, number>> = { LABELS: 240, MILESTONE: 190, PARENT_ISSUE: 220 };

/** One field's column width, shared by the header and every row so they line up. */
export function columnWidthOf(field: ProjectField): number {
  return WIDE_CELLS[field.dataType] ?? CELL_WIDTH;
}

/**
 * One item's leading glyph and colour, by what it is and where it stands.
 * `merged` borrows the accent colour rather than inventing a purple the theme
 * does not expose: the six status/accent tokens are what a plugin gets.
 */
export function itemGlyph(item: ProjectItem, colors: ThemeColors): { name: string; color: string } {
  if (item.kind === "draft") return { name: "FileText", color: colors.foregroundMuted };
  if (item.kind === "pull-request") {
    if (item.state === "merged") return { name: "GitMerge", color: colors.accent };
    if (item.state === "closed") return { name: "GitPullRequestClosed", color: colors.statusDanger };
    if (item.state === "draft") return { name: "GitPullRequestDraft", color: colors.foregroundMuted };
    return { name: "GitPullRequest", color: colors.statusSuccess };
  }
  if (item.state === "closed") return { name: "CircleSlash", color: colors.statusDanger };
  return { name: "CircleDot", color: colors.statusSuccess };
}

/** The fields a row shows beside its title: the view's visible ones in its order, minus the title itself. */
export function rowFieldsOf(visibleFieldIds: readonly string[], fields: readonly ProjectField[]): ProjectField[] {
  const shown: ProjectField[] = [];
  for (const id of visibleFieldIds) {
    const field = fields.find((each) => each.id === id);
    if (field !== undefined && field.dataType !== "TITLE") shown.push(field);
  }
  return shown;
}

/** `repo` out of `owner/repo`: the owner is the same for most of a project and costs width. */
export function shortRepository(repository: string | null): string {
  return repository === null ? "" : (repository.split("/")[1] ?? repository);
}

/** A label as a small chip: its own colour is data from GitHub, its text a theme colour. */
export function LabelChip({ styles, name, color }: { styles: ProjectsStyles; name: string; color: string }) {
  return (
    <View style={styles.labelChip}>
      <View style={[styles.labelDot, color === "" ? null : { backgroundColor: `#${color}` }]} />
      <Text style={styles.labelText} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}

function FieldCell({
  styles,
  item,
  field,
}: {
  styles: ProjectsStyles;
  item: ProjectItem;
  field: ProjectField;
}) {
  const value = fieldValueOf(item, field);
  const width = { width: columnWidthOf(field) };
  if (value === null) return <View style={width} />;
  return (
    <View style={[styles.cell, width]}>
      {value.kind === "labels" ? (
        <View style={styles.cellLabels}>
          {value.labels.slice(0, MAX_LABEL_CHIPS).map((label) => (
            <LabelChip key={label.name} styles={styles} name={label.name} color={label.color} />
          ))}
          {value.labels.length > MAX_LABEL_CHIPS ? (
            <Text style={styles.cellText}>+{value.labels.length - MAX_LABEL_CHIPS}</Text>
          ) : null}
        </View>
      ) : (
        <Text style={styles.cellText} numberOfLines={1}>
          {formatFieldValue(value, item.repository)}
        </Text>
      )}
    </View>
  );
}

/** What a screen reader hears for a row: the title, then each shown field as "Name: value". */
export function describeRow(item: ProjectItem, shown: readonly ProjectField[]): string {
  const parts = [item.title];
  for (const field of shown) {
    const value = fieldValueOf(item, field);
    if (value !== null) parts.push(`${field.name}: ${formatFieldValue(value, item.repository)}`);
  }
  return parts.join(", ");
}

/**
 * One item's row. On a wide window the view's own fields sit in fixed-width
 * cells after the title; on a compact one the row stays the title and its
 * `repo#number`, with a few label chips underneath when the view shows labels.
 */
export function ProjectItemRow({
  theme,
  styles,
  compact,
  item,
  shown,
  showRepository,
  onOpenUrl,
}: {
  theme: PluginSurfaceProps["theme"];
  styles: ProjectsStyles;
  compact: boolean;
  /** The project holds items from more than one repository, so a number says which. */
  showRepository: boolean;
  item: ProjectItem;
  shown: readonly ProjectField[];
  onOpenUrl: (url: string) => void;
}) {
  const glyph = itemGlyph(item, theme.colors);
  const press = useItemOpen(item, onOpenUrl);
  const wide = compact ? [] : shown.slice(0, MAX_WIDE_FIELDS);
  const showLabels = compact && shown.some((field) => field.dataType === "LABELS") && item.labels.length > 0;
  return (
    <Pressable
      style={styles.itemRowSpaced}
      accessibilityRole={press.role}
      accessibilityHint={press.hint}
      accessibilityState={{ selected: press.selected }}
      accessibilityLabel={describeRow(item, shown)}
      disabled={press.onPress === undefined}
      onPress={press.onPress}
    >
      <View style={press.selected ? [styles.itemRow, styles.itemRowSelected] : styles.itemRow}>
        <Icon name={glyph.name} size={16} color={glyph.color} />
        {!compact && item.number !== null ? (
          <Text style={showRepository ? styles.itemNumberRepo : styles.itemNumber} numberOfLines={1}>
            {showRepository ? `${shortRepository(item.repository)}#${item.number}` : `#${item.number}`}
          </Text>
        ) : null}
        <Text style={styles.itemTitle} numberOfLines={1}>
          {item.title}
        </Text>
        {compact && item.repository !== null && item.number !== null ? (
          <Text style={styles.itemMeta}>
            {item.repository}#{item.number}
          </Text>
        ) : null}
        {wide.map((field) => (
          <FieldCell key={field.id} styles={styles} item={item} field={field} />
        ))}
      </View>
      {showLabels ? (
        <View style={styles.compactLabels}>
          {item.labels.slice(0, MAX_LABEL_CHIPS).map((label) => (
            <LabelChip key={label.name} styles={styles} name={label.name} color={label.color} />
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}
