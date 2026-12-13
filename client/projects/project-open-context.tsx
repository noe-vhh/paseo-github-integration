import { createContext, useContext } from "react";

import type { ProjectItem } from "../../shared/projects";
import { type DetailTarget, toDetailTarget } from "../lib/project-detail";

/**
 * How a project's rows and cards open an item in the board's detail panel.
 * The panel belongs to the surface, which renders it over the Projects tab, so
 * it is reached through a context rather than threaded as props through every
 * component between the surface and a row. Outside a provider (`null`) a row
 * keeps its old behaviour and opens the item on GitHub.
 */
export interface ProjectOpen {
  /** Opens the panel on a target `toDetailTarget` made. Read-only: the panel offers no approve or merge. */
  openDetails: (target: DetailTarget) => void;
  /** The open item's node id, so its row or card can show it is the one on screen. */
  selectedId: string | null;
}

export const ProjectOpenContext = createContext<ProjectOpen | null>(null);

function useProjectOpen(): ProjectOpen | null {
  return useContext(ProjectOpenContext);
}

/** What a row or card needs to behave as a control: its press, how it announces itself, and whether it is the open one. */
export interface ItemOpen {
  onPress: (() => void) | undefined;
  role: "button" | "link" | "text";
  hint: string | undefined;
  selected: boolean;
}

/**
 * How one project item responds to a press. With a panel to open it, and
 * something for the panel to show, it opens the panel; otherwise a GitHub URL
 * opens in the browser, as before; a draft note with neither is inert.
 */
export function useItemOpen(item: ProjectItem, onOpenUrl: (url: string) => void): ItemOpen {
  const open = useProjectOpen();
  // Once per render: `null` means there is nothing for the panel to show (a draft note).
  const target = open === null ? null : toDetailTarget(item);
  const url = item.url;
  if (open !== null && target !== null) {
    return {
      onPress: () => open.openDetails(target),
      role: "button",
      hint: "Opens details in a panel",
      selected: open.selectedId === item.id,
    };
  }
  return {
    onPress: url !== null ? () => onOpenUrl(url) : undefined,
    role: url !== null ? "link" : "text",
    hint: undefined,
    selected: false,
  };
}
