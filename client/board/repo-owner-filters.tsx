import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { normalizeSearchText, repositoryMatchesQuery } from "../lib/search";
import type { Styles } from "../theme/use-styles";

interface HiddenSetFilterProps {
  /** What the options are called in full, and as the button shortens it: "repositories"/"repos". */
  noun: { name: string; short: string };
  options: readonly string[];
  hidden: ReadonlySet<string>;
  open: boolean;
  styles: Styles;
  /** Whether one option answers to what was typed; only called with a non-empty query. */
  matches: (option: string, query: string) => boolean;
  /** How many items each option would show, when the dropdown has a count column. */
  counts?: ReadonlyMap<string, number>;
  onToggleOpen: () => void;
  onToggle: (option: string) => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
}

/**
 * A dropdown of checkboxes with an always-visible search box. The selection is
 * held as the set of *hidden* options rather than the visible ones, so one that
 * only shows up on a later refresh — or that the saved filter has never seen —
 * arrives selected, which is what "starts with all selected" means once the
 * board can change under the filter. The repository and owner filters are both
 * this, so the two dropdowns read as one control.
 */
function HiddenSetFilter({
  noun,
  options,
  hidden,
  open,
  styles,
  matches,
  counts,
  onToggleOpen,
  onToggle,
  onSelectAll,
  onSelectNone,
}: HiddenSetFilterProps) {
  const selected = options.filter((option) => !hidden.has(option)).length;
  const allSelected = selected === options.length;
  const [query, setQuery] = useState("");
  // The search stays behind when the dropdown closes, so reopening it does not
  // silently keep a scoped-down list the user cannot see the reason for.
  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);
  const typed = query.trim();
  const visible = typed === "" ? options : options.filter((option) => matches(option, typed));

  return (
    <View style={styles.filterAnchor}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Filter ${noun.name}: ${selected} of ${options.length} shown`}
        accessibilityState={{ expanded: open }}
        style={styles.ghostButton}
        onPress={onToggleOpen}
      >
        <Text style={styles.ghostButtonLabel}>
          {allSelected ? `All ${noun.short}` : `${selected}/${options.length} ${noun.short}`} ▾
        </Text>
      </Pressable>
      {open ? (
        <View style={styles.dropdown}>
          <View style={styles.dropdownActions}>
            <Pressable style={styles.chipButton} onPress={onSelectAll}>
              <Text style={styles.chipLabel}>All</Text>
            </Pressable>
            <Pressable style={styles.chipButton} onPress={onSelectNone}>
              <Text style={styles.chipLabel}>None</Text>
            </Pressable>
          </View>
          <TextInput
            accessibilityLabel={`Filter ${noun.name} by name`}
            style={styles.popoverSearch}
            placeholder={`Filter ${noun.name}…`}
            placeholderTextColor={styles.popoverEmpty.color}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
          />
          <ScrollView contentContainerStyle={styles.dropdownList}>
            {visible.length === 0 ? (
              <Text style={styles.popoverEmpty}>No {noun.name} match.</Text>
            ) : (
              visible.map((option) => {
                const checked = !hidden.has(option);
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    onPress={() => onToggle(option)}
                    style={({ pressed }) => [styles.dropdownRow, pressed ? styles.cardPressed : null]}
                  >
                    <View style={[styles.checkbox, checked ? styles.checkboxChecked : null]}>
                      {checked ? <Text style={styles.checkmark}>✓</Text> : null}
                    </View>
                    <Text style={styles.dropdownLabel} numberOfLines={1}>
                      {option}
                    </Text>
                    {counts === undefined ? null : (
                      <Text style={styles.dropdownCount}>{counts.get(option) ?? 0}</Text>
                    )}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

/** Repository filter: a typed word may be any part of `owner/name`, separators ignored. */
export function RepoFilter({
  repositories,
  hidden,
  open,
  styles,
  onToggleOpen,
  onToggleRepo,
  onSelectAll,
  onSelectNone,
}: {
  repositories: readonly string[];
  hidden: ReadonlySet<string>;
  open: boolean;
  styles: Styles;
  onToggleOpen: () => void;
  onToggleRepo: (repository: string) => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
}) {
  return (
    <HiddenSetFilter
      noun={{ name: "repositories", short: "repos" }}
      options={repositories}
      hidden={hidden}
      open={open}
      styles={styles}
      matches={repositoryMatchesQuery}
      onToggleOpen={onToggleOpen}
      onToggle={onToggleRepo}
      onSelectAll={onSelectAll}
      onSelectNone={onSelectNone}
    />
  );
}

/**
 * Owner filter, alongside the repository one: the distinct owners on the
 * board, each with how many items the current mode and relation filter would
 * show for it.
 */
export function OwnerFilter({
  owners,
  counts,
  hidden,
  open,
  styles,
  onToggleOpen,
  onToggleOwner,
  onSelectAll,
  onSelectNone,
}: {
  owners: readonly string[];
  counts: ReadonlyMap<string, number>;
  hidden: ReadonlySet<string>;
  open: boolean;
  styles: Styles;
  onToggleOpen: () => void;
  onToggleOwner: (owner: string) => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
}) {
  return (
    <HiddenSetFilter
      noun={{ name: "owners", short: "owners" }}
      options={owners}
      hidden={hidden}
      open={open}
      styles={styles}
      matches={(owner, query) => normalizeSearchText(owner).includes(normalizeSearchText(query))}
      counts={counts}
      onToggleOpen={onToggleOpen}
      onToggle={onToggleOwner}
      onSelectAll={onSelectAll}
      onSelectNone={onSelectNone}
    />
  );
}
