import { cellAddress, parseCell, type Bounds } from "./address";
import { PliError } from "@pli.dev/core";
import type { Cell, Sheet } from "./model";
import type { HtmlPaste } from "./pastehtml";
import type { HtmlTable } from "./html";
import { mergedRanges } from "./rule";
import { anyHidden, landing } from "./visible";

/*
 * Pasting over hidden rows and columns. What is pasted is laid out as if the cells were next to each other, and then each row
 * and column of it is moved onto the next one that isn't hidden, so hidden rows and columns are stepped over and never written.
 */

/** The same table without the formulas the source wrote: pasted across hidden rows or columns they would point at the wrong cells, so the cells keep what they showed. */
export function withoutFormulas(table: HtmlTable): HtmlTable {
  return { ...table, rows: table.rows.map((row) => row.map(({ formula: _formula, ...rest }) => rest)) };
}

/** Whether a paste that lands on `target` would meet hidden rows or columns. */
export function meetsHidden(sheet: Sheet, target: Bounds): boolean {
  return anyHidden(sheet, target);
}

/**
 * A plan for pasting laid out from `origin`, moved so that it lands on the rows and columns that aren't hidden. Sizes, tables and
 * data bars the plan brought along are left out (they were laid out for the cells side by side).
 */
export function spreadPlan(sheet: Sheet, origin: { row: number; col: number }, plan: HtmlPaste): HtmlPaste {
  const t = plan.target;
  const rows = landing(sheet, "row", origin.row, t.r2 - origin.row + 1);
  const cols = landing(sheet, "col", origin.col, t.c2 - origin.col + 1);
  if (!rows || !cols) throw new PliError("out_of_range", "That doesn't fit on the sheet");
  const row = (r: number) => rows[r - origin.row]!;
  const col = (c: number) => cols[c - origin.col]!;
  const cells: Record<string, Cell | null> = {};
  for (const [key, cell] of Object.entries(plan.cells)) {
    const p = parseCell(key)!;
    if (p.row - origin.row >= rows.length || p.col - origin.col >= cols.length) continue;
    cells[cellAddress(row(p.row), col(p.col))] = cell;
  }
  // A merged range that has to straddle a hidden row or column isn't kept.
  const merges = plan.merges.flatMap((m): Bounds[] => {
    const next: Bounds = { r1: row(m.r1), c1: col(m.c1), r2: row(m.r2), c2: col(m.c2) };
    return next.r2 - next.r1 === m.r2 - m.r1 && next.c2 - next.c1 === m.c2 - m.c1 ? [next] : [];
  });
  const rowSet = new Set(rows);
  const colSet = new Set(cols);
  const touched = (m: Bounds) => {
    for (let r = m.r1; r <= m.r2; r++) if (rowSet.has(r)) for (let c = m.c1; c <= m.c2; c++) if (colSet.has(c)) return true;
    return false;
  };
  const unmerge = mergedRanges(sheet).filter(touched);
  return { cells, merges, unmerge, target: { r1: rows[0]!, c1: cols[0]!, r2: rows[rows.length - 1]!, c2: cols[cols.length - 1]! }, after: [] };
}
