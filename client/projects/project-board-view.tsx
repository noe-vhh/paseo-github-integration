import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { projectNotices } from "../lib/project-notices";
import { emptyMessage } from "../lib/project-search";
import { githubUrlFor, itemsInView, selectView, viewItemCount } from "../lib/project-views";
import { buildControlsStyles } from "./project-controls.styles";
import { ProjectSearchBox } from "./project-search-box";
import { ProjectViewControls } from "./project-view-controls";
import type { ProjectItem, ProjectView } from "../../shared/projects";
import { ProjectViewBody } from "./project-view-body";
import { ProjectViewTabs } from "./project-view-tabs";
import type { ProjectsStyles } from "./projects.styles";
import { useFoldedGroups } from "./use-folded-groups";
import { useProjectQuery } from "./use-project-query";
import { useProjectSearch } from "./use-project-search";
import { useTabOrder } from "./use-tab-order";
import { useViewOverrides } from "./use-view-overrides";

/** A stable empty list for the search hook while the project is loading. */
const NO_ITEMS: readonly ProjectItem[] = [];
const NO_VIEWS: readonly ProjectView[] = [];

/**
 * One project rendered as its own board: its saved views as tabs (each runs
 * the view's own filter, applied by GitHub), and under the selected one its
 * items. Pages through every item (up to the server's cap,
 * said so when it bites) and keeps the answer in the query cache, so
 * reopening a project is instant until Refresh or `STALE_AFTER_MS`. Each tab
 * is grouped, sorted and shown with the fields its view is saved with.
 */
export function ProjectBoardView({
  theme,
  styles,
  compact,
  owner,
  number,
  initialViewId,
  savedOrder,
  onViewChange,
  onOrderChange,
  onOpenUrl,
  onClose,
}: {
  theme: PluginSurfaceProps["theme"];
  styles: ProjectsStyles;
  compact: boolean;
  owner: string;
  number: number;
  /** The tab the project was left on, if it is remembered; a view since deleted falls back to the first. */
  initialViewId: string | null;
  /** The tab order the user set for this project (view ids), or empty for GitHub's. */
  savedOrder: readonly string[];
  onViewChange: (viewId: string) => void;
  onOrderChange: (order: string[]) => void;
  onOpenUrl: (url: string) => void;
  onClose: () => void;
}) {
  const {
    project: detail,
    loading: detailLoading,
    refreshing,
    error: detailError,
    refresh,
    loadingMore,
    moreStep,
    loadMore,
    loadMoreError,
  } = useProjectQuery(owner, number);

  // The picked view's id. `selectView` resolves it on every render, so a view
  // that vanished after Refresh falls back to the first instead of to nothing.
  const [selectedId, setSelectedId] = useState<string | null>(initialViewId);
  const tabs = useTabOrder(detail === null ? NO_VIEWS : detail.views, savedOrder, onOrderChange);
  const views = tabs.ordered;
  const view = selectView(views, selectedId);

  const fields = detail?.fields ?? [];
  const { override, effective, setOverride } = useViewOverrides(view);
  const controls = useMemo(() => buildControlsStyles(theme, compact), [theme, compact]);
  const { query, setQuery, searched } = useProjectSearch(detail === null ? NO_ITEMS : detail.items);
  const inView = useMemo(() => itemsInView(searched, view), [searched, view]);
  const counts = useMemo(() => {
    const byView = new Map<string, number>();
    if (detail !== null) for (const each of detail.views) byView.set(each.id, viewItemCount(searched, each));
    return byView;
  }, [detail, searched]);

  const { collapsed, toggle } = useFoldedGroups(view === null ? "" : view.id);

  // A bare #12 is enough unless the project mixes repositories.
  const manyRepositories = useMemo(
    () => new Set(inView.map((item) => item.repository)).size > 1,
    [inView],
  );

  const shownTotal = detail === null ? 0 : detail.items.length;
  const notices = projectNotices(detail, moreStep, loadingMore, loadMore, loadMoreError);
  const githubUrl = githubUrlFor(detail === null ? "" : detail.url, view);

  return (
    <View style={styles.screen}>
      <View style={styles.detailHeader}>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.iconButton}>
          <Icon name="ChevronLeft" size={18} color={theme.colors.foreground} />
        </Pressable>
        <Text style={styles.detailTitle} numberOfLines={1}>
          {detail !== null && detail.title !== "" ? detail.title : "Project"}
        </Text>
        <View style={styles.headerSpacer} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh project"
          disabled={refreshing}
          style={styles.iconButton}
          onPress={() => void refresh()}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color={theme.colors.accent} />
          ) : (
            <Icon name="RefreshCw" size={16} color={theme.colors.foreground} />
          )}
        </Pressable>
        {githubUrl !== "" ? (
          <Pressable
            accessibilityRole="button"
            style={styles.button}
            onPress={() => onOpenUrl(githubUrl)}
          >
            <Text style={styles.buttonLabel}>Open on GitHub</Text>
          </Pressable>
        ) : null}
      </View>
      {detailLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={theme.colors.accent} />
        </View>
      ) : detailError !== null ? (
        <View style={styles.centered}>
          <Text style={styles.danger}>{detailError}</Text>
        </View>
      ) : (
        <>
          <ProjectViewTabs
            theme={theme}
            styles={styles}
            controls={controls}
            views={views}
            counts={counts}
            selectedId={view === null ? null : view.id}
            custom={tabs.custom}
            onSelect={(id) => {
              setSelectedId(id);
              onViewChange(id);
            }}
            onMove={tabs.move}
            onPlace={tabs.place}
            onReset={tabs.reset}
          />
          <View style={controls.row}>
            <ProjectSearchBox theme={theme} controls={controls} query={query} onChange={setQuery} />
            {view === null ? null : (
              <ProjectViewControls
                controls={controls}
                view={view}
                effective={effective ?? view}
                fields={fields}
                override={override}
                onChange={setOverride}
              />
            )}
          </View>
          <ProjectViewBody
            key={view === null ? "" : view.id}
            theme={theme}
            styles={styles}
            compact={compact}
            view={effective}
            fields={fields}
            items={inView}
            showRepository={manyRepositories}
            collapsed={collapsed}
            emptyText={emptyMessage(shownTotal, query)}
            {...notices}
            onToggle={toggle}
            onOpenOnGitHub={() => githubUrl !== "" && onOpenUrl(githubUrl)}
            onOpenUrl={onOpenUrl}
          />
        </>
      )}
    </View>
  );
}
