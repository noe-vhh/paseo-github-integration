import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, TextInput, View } from "react-native";

import type { ControlsStyles } from "./project-controls.styles";

/**
 * The search box over a project's list. It narrows the open view as you type
 * (see `filterProjectItems`), and a clear button appears once there is
 * something to clear. The text lives in the board view, so it survives
 * switching tabs and is dropped when the project is closed.
 */
export function ProjectSearchBox({
  theme,
  controls,
  query,
  onChange,
}: {
  theme: PluginSurfaceProps["theme"];
  controls: ControlsStyles;
  query: string;
  onChange: (next: string) => void;
}) {
  return (
    <View style={controls.searchWrap}>
      <TextInput
        accessibilityLabel="Search this view: a plain word matches title, number, labels, people, milestone or repository; /name a repository, #123 a number, @login a person"
        style={controls.searchInput}
        placeholder="Search this view, or /repo #123 @person"
        placeholderTextColor={theme.colors.foregroundMuted}
        value={query}
        onChangeText={onChange}
        autoCorrect={false}
      />
      {query !== "" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          style={controls.clear}
          onPress={() => onChange("")}
        >
          <Icon name="X" size={14} color={theme.colors.foregroundMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}
