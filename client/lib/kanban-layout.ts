/** A column's narrowest width: room for a title of two lines and a few chips. */
export const COLUMN_WIDTH = 280;
/** The space between columns, in the header row and in every lane. */
export const COLUMN_GAP = 12;

/** The inset between the window's edges and the outer columns (the list view's padding). */
export function boardInset(compact: boolean): number {
  return compact ? 12 : 20;
}

/**
 * The narrowest the board may get for `columnCount` columns, with an `inset` on each side: every
 * column at `COLUMN_WIDTH`, the gaps between them, and both insets. Boxes are border-box on web and
 * in Yoga, so the inset is part of this width. Under it the board scrolls sideways; over it the
 * columns share the extra room by flex, so nothing is measured and no remainder is left over.
 */
export function boardMinWidth(columnCount: number, inset: number): number {
  return columnCount * COLUMN_WIDTH + Math.max(0, columnCount - 1) * COLUMN_GAP + 2 * inset;
}
