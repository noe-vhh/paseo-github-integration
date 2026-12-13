import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";

import type { ProjectField, ProjectItem } from "../../shared/projects";
import { fieldValueOf, formatFieldValue } from "../lib/project-field-values";
import { cardsShown, CARDS_PER_CELL } from "../lib/project-board";
import { describeRow, itemGlyph, LabelChip, MAX_LABEL_CHIPS, shortRepository } from "./project-item-row";
import { useItemOpen } from "./project-open-context";
import type { KanbanStyles } from "./project-kanban.styles";
import type { ProjectsStyles } from "./projects.styles";



/**
 * One item as a card: its glyph and number, the title (two lines at most),
 * then the view's other fields — labels as chips, the rest as one muted line
 * each. The column and lane fields are left off the card, because where it
 * sits already says them. Pressing it opens the item on GitHub.
 */
export function BoardCard({
  theme,
  styles,
  kanban,
  item,
  where,
  fields,
  showRepository,
  onOpenUrl,
}: {
  theme: PluginSurfaceProps["theme"];
  styles: ProjectsStyles;
  kanban: KanbanStyles;
  item: ProjectItem;
  /** The column (and lane) the card sits in: sighted users see it, so a screen reader is told. */
  where: string;
  fields: readonly ProjectField[];
  showRepository: boolean;
  onOpenUrl: (url: string) => void;
}) {
  const glyph = itemGlyph(item, theme.colors);
  const press = useItemOpen(item, onOpenUrl);
  const number =
    item.number === null ? "" : showRepository ? `${shortRepository(item.repository)}#${item.number}` : `#${item.number}`;
  return (
    <Pressable
      style={press.selected ? [kanban.card, kanban.cardSelected] : kanban.card}
      accessibilityRole={press.role}
      accessibilityHint={press.hint}
      accessibilityState={{ selected: press.selected }}
      accessibilityLabel={`${number !== "" ? `${number} ` : ""}${describeRow(item, fields)}, in ${where}`}
      disabled={press.onPress === undefined}
      onPress={press.onPress}
    >
      <View style={kanban.cardTop}>
        <Icon name={glyph.name} size={14} color={glyph.color} />
        {number !== "" ? <Text style={kanban.cardNumber}>{number}</Text> : null}
        <Text style={kanban.cardTitle} numberOfLines={2}>
          {item.title}
        </Text>
      </View>
      {fields.map((field) => {
        const value = fieldValueOf(item, field);
        if (value === null) return null;
        if (value.kind === "labels") {
          return (
            <View key={field.id} style={kanban.cardLabels}>
              {value.labels.slice(0, MAX_LABEL_CHIPS).map((label) => (
                <LabelChip key={label.name} styles={styles} name={label.name} color={label.color} />
              ))}
              {value.labels.length > MAX_LABEL_CHIPS ? (
                <Text style={kanban.cardMeta}>+{value.labels.length - MAX_LABEL_CHIPS}</Text>
              ) : null}
            </View>
          );
        }
        return (
          <Text key={field.id} style={kanban.cardMeta} numberOfLines={1}>
            {formatFieldValue(value, item.repository)}
          </Text>
        );
      })}
    </Pressable>
  );
}

/** One cell: its first cards, and a button that shows `CARDS_PER_CELL` more until none are left. */
export function BoardCell({
  theme,
  styles,
  kanban,
  cell,
  columnLabel,
  laneLabel,
  extra,
  fields,
  showRepository,
  onShowMore,
  onOpenUrl,
}: {
  theme: PluginSurfaceProps["theme"];
  styles: ProjectsStyles;
  kanban: KanbanStyles;
  cell: readonly ProjectItem[];
  columnLabel: string;
  laneLabel: string;
  extra: number;
  fields: readonly ProjectField[];
  showRepository: boolean;
  onShowMore: () => void;
  onOpenUrl: (url: string) => void;
}) {
  const { cards, hidden } = cardsShown(cell, extra);
  const where = laneLabel === "" ? columnLabel : `${columnLabel}, ${laneLabel}`;
  return (
    <View style={kanban.cell}>
      {cards.map((item) => (
        <BoardCard
          key={item.itemId}
          theme={theme}
          styles={styles}
          kanban={kanban}
          item={item}
          where={where}
          fields={fields}
          showRepository={showRepository}
          onOpenUrl={onOpenUrl}
        />
      ))}
      {hidden > 0 ? (
        <Pressable
          style={kanban.showMore}
          accessibilityRole="button"
          accessibilityLabel={`Show ${Math.min(hidden, CARDS_PER_CELL)} more in ${where}`}
          onPress={onShowMore}
        >
          <Text style={kanban.showMoreLabel}>Show {Math.min(hidden, CARDS_PER_CELL)} more ({hidden} left)</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
