import { useState } from "react";
import { Pressable, Text } from "react-native";

import type { ProjectField, ProjectView } from "../../shared/projects";
import {
  groupableFields,
  groupLabelOf,
  isModified,
  sortableFields,
  sortLabelOf,
  type ViewOverride,
} from "./project-overrides";
import { type MenuOption, ProjectControlMenu } from "./project-control-menu";
import type { ControlsStyles } from "./project-controls.styles";

/** The two choices every menu starts with: what the saved view says, and nothing. */
const SAVED = "\0saved";
const NONE = "\0none";
const FIRST_OPTIONS: MenuOption[] = [
  { id: SAVED, label: "As saved view" },
  { id: NONE, label: "None" },
];

/**
 * Group and sort for the open view, for now. They change only what this
 * screen shows (see `useViewOverrides`), so a changed control is outlined and a
 * Reset puts the saved view back. A board's group control is its swimlanes:
 * its columns are what its column field says.
 */
export function ProjectViewControls({
  controls,
  view,
  effective,
  fields,
  override,
  onChange,
}: {
  controls: ControlsStyles;
  /** The saved view: what a control reads its kind (table or board) from. */
  view: ProjectView;
  /** The view with the changes applied: what the controls say they are set to. */
  effective: ProjectView;
  fields: readonly ProjectField[];
  override: ViewOverride | undefined;
  onChange: (next: ViewOverride | undefined) => void;
}) {
  const [open, setOpen] = useState<"group" | "sort" | null>(null);
  const board = view.layout === "BOARD_LAYOUT";
  const sortKey = effective.sortBy[0];

  const named = (list: readonly ProjectField[]): MenuOption[] => list.map((f) => ({ id: f.id, label: f.name }));
  const groupOptions = [...FIRST_OPTIONS, ...named(groupableFields(fields))];
  const sortOptions = [FIRST_OPTIONS[0] as MenuOption, { id: NONE, label: "Project order" }, ...named(sortableFields(fields))];
  const groupSelected = override?.groupBy === undefined ? SAVED : override.groupBy === null ? NONE : override.groupBy;
  const sortSelected = override?.sort === undefined ? SAVED : override.sort === null ? NONE : (override.sort[0]?.fieldId ?? NONE);

  const choose = (kind: "group" | "sort", id: string) => {
    setOpen(null);
    if (kind === "group") {
      onChange({ ...override, groupBy: id === SAVED ? undefined : id === NONE ? null : id });
    } else if (id === SAVED || id === NONE) {
      onChange({ ...override, sort: id === SAVED ? undefined : null });
    } else {
      onChange({ ...override, sort: [{ fieldId: id, direction: sortKey?.direction ?? "ASC" }] });
    }
  };

  return (
    <>
      <ProjectControlMenu
        controls={controls}
        label={`${board ? "Swimlanes" : "Group"}: ${groupLabelOf(effective, fields)}`}
        accessibilityLabel={`${board ? "Swimlanes" : "Group"}: ${groupLabelOf(effective, fields)}, for now`}
        modified={override?.groupBy !== undefined}
        open={open === "group"}
        options={groupOptions}
        selectedId={groupSelected}
        onToggle={() => setOpen(open === "group" ? null : "group")}
        onSelect={(id) => choose("group", id)}
      />
      <ProjectControlMenu
        controls={controls}
        label={`Sort: ${sortLabelOf(effective, fields)}`}
        accessibilityLabel={`Sort: ${sortLabelOf(effective, fields)}, for now`}
        modified={override?.sort !== undefined}
        open={open === "sort"}
        options={sortOptions}
        selectedId={sortSelected}
        onToggle={() => setOpen(open === "sort" ? null : "sort")}
        onSelect={(id) => choose("sort", id)}
      />
      {sortKey !== undefined ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={sortKey.direction === "DESC" ? "Sorted descending, switch to ascending" : "Sorted ascending, switch to descending"}
          style={controls.menuButton}
          onPress={() =>
            onChange({ ...override, sort: [{ ...sortKey, direction: sortKey.direction === "DESC" ? "ASC" : "DESC" }, ...effective.sortBy.slice(1)] })
          }
        >
          <Text style={controls.menuButtonLabel}>{sortKey.direction === "DESC" ? "↓" : "↑"}</Text>
        </Pressable>
      ) : null}
      {isModified(override) ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Reset to the saved view" onPress={() => onChange(undefined)}>
          <Text style={controls.resetLabel}>Reset</Text>
        </Pressable>
      ) : null}
    </>
  );
}
