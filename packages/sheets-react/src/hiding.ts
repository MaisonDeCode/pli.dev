import { caret, cellHidden, isSingleCell, landing, visibleList, visiblePosition, withShownActive, type Bounds, type CellPos, type GridSelection, type Hiding, type Sheet } from "@pli.dev/sheets";

/**
 * What the keys step over on a sheet: its hidden rows and columns, with the rows a filter view being shown hides or shows for
 * this person laid over them. The sheet itself comes back when no view changes anything.
 */
export function shownHiding(sheet: Sheet, view?: { hide: readonly number[]; show: readonly number[] } | null): Hiding {
  if (!view || (!view.hide.length && !view.show.length)) return sheet;
  const rows = { ...sheet.rows };
  for (const r of view.hide) rows[String(r)] = { ...rows[String(r)], hidden: true };
  for (const r of view.show) {
    const { hidden: _gone, ...rest } = rows[String(r)] ?? {};
    if (Object.keys(rest).length) rows[String(r)] = rest;
    else delete rows[String(r)];
  }
  return { rows, columns: sheet.columns };
}

/**
 * The selection with nothing active on a hidden row or column: a single hidden cell becomes the nearest shown one (the next
 * one down or to the right, or failing that the one before), and a range keeps its shape with its active cell on a shown cell.
 * The same selection comes back when it needs no change.
 */
export function shownSelection(hiding: Hiding, sel: GridSelection): GridSelection {
  if (isSingleCell(sel) && !sel.more?.length) {
    const at = sel.anchor;
    return cellHidden(hiding, at.row, at.col) ? caret(visiblePosition(hiding, at)) : sel;
  }
  return withShownActive(sel, hiding);
}

/**
 * The far corner of what a paste of `range` (taken from `from`) fills when its top left is `origin` on `to`: hidden rows and
 * columns are not copied and not pasted into, so the paste is as many shown rows and columns as the copy had, and can end
 * further down and to the right than the copy was tall and wide. With `transpose` rows and columns change places.
 */
export function pastedFocus(from: Hiding, to: Hiding, range: Bounds, origin: CellPos, transpose: boolean): CellPos {
  const rows = visibleList(from, "row", range.r1, range.r2).length;
  const cols = visibleList(from, "col", range.c1, range.c2).length;
  // A transposed paste is laid out from the corner, without regard to hidden cells of the source.
  if (transpose) return { row: origin.row + (range.c2 - range.c1), col: origin.col + (range.r2 - range.r1) };
  const down = landing(to, "row", origin.row, Math.max(1, rows));
  const across = landing(to, "col", origin.col, Math.max(1, cols));
  return { row: down?.[down.length - 1] ?? origin.row + rows - 1, col: across?.[across.length - 1] ?? origin.col + cols - 1 };
}
