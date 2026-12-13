import { Pressable, Text, TextInput, View } from "react-native";

import { BOARD_MODES } from "../lib/board-modes";
import type { BoardMode } from "../lib/board-modes";
import type { Styles } from "../theme/use-styles";
import { OwnerFilter, RepoFilter } from "./repo-owner-filters";
import { RelationFilterBar } from "./relation-filter-bar";
import { SortFilter } from "./sort-filter";
import type {
  HiddenSelection,
  OpenBoardFilter,
  OwnerSelection,
  RelationChoice,
  SearchBox,
  SortChoice,
} from "./use-board-filters";

/**
 * The mode switcher: the four ways the board can be viewed, one at a time.
 * Discussions only earns a place once there is something to show for it, or
 * a reason it failed to load — `showDiscussionsMode` is where that is
 * decided, upstream of this bar.
 */
export function BoardModeBar({
  mode,
  showDiscussionsMode,
  selectColumnMode,
  styles,
}: {
  mode: BoardMode;
  showDiscussionsMode: boolean;
  selectColumnMode: (id: BoardMode) => void;
  styles: Styles;
}) {
  return (
    <View style={styles.modeBar}>
      {/* `.map`, not `for…of`: a closure made in a loop body captures the
          binding's final value under Hermes. */}
      {BOARD_MODES.filter((entry) => entry.id !== "discussions" || showDiscussionsMode).map(
        (entry) => {
          const active = entry.id === mode;
          return (
            <Pressable
              key={entry.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => selectColumnMode(entry.id)}
              style={[styles.modeButton, active ? styles.modeButtonActive : null]}
            >
              <Text style={[styles.modeButtonLabel, active ? styles.modeButtonLabelActive : null]}>
                {entry.label}
              </Text>
            </Pressable>
          );
        },
      )}
    </View>
  );
}

/**
 * The relation, owner, repository and sort filters, plus the search field —
 * hidden entirely on the Projects mode and on the settings screen, neither of
 * which the filter pipeline touches.
 */
export function BoardFilterBar({
  relation,
  owners,
  repos,
  sort,
  search,
  openFilter,
  setOpenFilter,
  styles,
}: {
  relation: RelationChoice;
  owners: OwnerSelection;
  repos: HiddenSelection;
  sort: SortChoice;
  search: SearchBox;
  openFilter: OpenBoardFilter;
  setOpenFilter: (next: OpenBoardFilter) => void;
  styles: Styles;
}) {
  return (
    <View style={styles.filterBar}>
      <RelationFilterBar
        filters={relation.options}
        active={relation.active}
        counts={relation.counts}
        styles={styles}
        onSelect={relation.commit}
      />
      {owners.options.length > 0 ? (
        <OwnerFilter
          selection={owners}
          open={openFilter === "owner"}
          styles={styles}
          onToggleOpen={() => setOpenFilter(openFilter === "owner" ? null : "owner")}
        />
      ) : null}
      {repos.options.length > 0 ? (
        <RepoFilter
          selection={repos}
          open={openFilter === "repo"}
          styles={styles}
          onToggleOpen={() => setOpenFilter(openFilter === "repo" ? null : "repo")}
        />
      ) : null}
      <SortFilter
        orders={sort.options}
        active={sort.active}
        open={openFilter === "sort"}
        styles={styles}
        onToggleOpen={() => setOpenFilter(openFilter === "sort" ? null : "sort")}
        onSelect={(id) => {
          sort.commit(id);
          setOpenFilter(null);
        }}
      />
      <TextInput
        accessibilityLabel="Search: a plain word matches title, repository, number, author or label; /name a repository, #123 a number, @login an author"
        style={styles.searchInput}
        placeholder="Search, or /repo #123 @author"
        placeholderTextColor={styles.subtle.color}
        value={search.query}
        onChangeText={search.set}
        autoCorrect={false}
      />
    </View>
  );
}
