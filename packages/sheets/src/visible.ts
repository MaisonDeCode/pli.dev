import { colName, colNumber, parseCell, type Bounds } from "./address";
import { MAX_COLS, MAX_ROWS, type Dimension, type Sheet } from "./model";
import { isError, type Value } from "./values";

/*
 * Hidden rows and columns. A row or column is hidden when its entry in `sheet.rows` or `sheet.columns` says `hidden`, whoever hid
 * it: a person, a collapsed group, or a filter (a filter hides the rows that don't match, as any other hidden rows). Everything
 * that works on what a person sees, such as the keys, the statistics of a selection, copying, pasting and formatting, goes
 * through here so that hidden cells are left alone the way Excel and Google Sheets leave them.
 */

type Axis = "row" | "col";
type Hiding = Pick<Sheet, "rows" | "columns">;

/** The sorted indexes hidden along an axis, kept for as long as the sheet holds the same dimension object. */
const cache = new WeakMap<object, readonly number[]>();

/** The hidden rows (`"row"`) or columns (`"col"`) of a sheet, in order. */
export function hiddenIndexes(sheet: Hiding, axis: Axis): readonly number[] {
  const dims: Record<string, Dimension> | undefined = axis === "row" ? sheet.rows : sheet.columns;
  if (!dims) return [];
  let hit = cache.get(dims);
  if (!hit) {
    const out: number[] = [];
    for (const [k, d] of Object.entries(dims)) {
      if (!d.hidden) continue;
      const n = axis === "row" ? Number(k) : colNumber(k);
      if (n >= 1 && n <= (axis === "row" ? MAX_ROWS : MAX_COLS)) out.push(n);
    }
    out.sort((a, b) => a - b);
    hit = out;
    cache.set(dims, hit);
  }
  return hit;
}

/** Whether a row is hidden. */
export function rowHidden(sheet: Hiding, row: number): boolean {
  return !!sheet.rows?.[String(row)]?.hidden;
}

/** Whether a column (by number) is hidden. */
export function colHidden(sheet: Hiding, col: number): boolean {
  return !!sheet.columns?.[colName(col)]?.hidden;
}

/** Whether a cell is in a hidden row or a hidden column. */
export function cellHidden(sheet: Hiding, row: number, col: number): boolean {
  return rowHidden(sheet, row) || colHidden(sheet, col);
}

/** Whether a cell by its address is in a hidden row or column. */
export function addressHidden(sheet: Hiding, address: string): boolean {
  const p = parseCell(address);
  return !!p && cellHidden(sheet, p.row, p.col);
}

/** Whether the sheet has any hidden row or column at all (a quick way to leave the work out). */
export function hasHiddenCells(sheet: Hiding): boolean {
  return hiddenIndexes(sheet, "row").length > 0 || hiddenIndexes(sheet, "col").length > 0;
}

/** Whether any row or column of the range is hidden. */
export function anyHidden(sheet: Hiding, b: Bounds): boolean {
  return hiddenIndexes(sheet, "row").some((r) => r >= b.r1 && r <= b.r2) || hiddenIndexes(sheet, "col").some((c) => c >= b.c1 && c <= b.c2);
}

/** The stretches of rows (or columns) from `from` to `to` that are not hidden, as `[first, last]` pairs. */
export function visibleRuns(sheet: Hiding, axis: Axis, from: number, to: number): [number, number][] {
  const out: [number, number][] = [];
  let start = from;
  for (const h of hiddenIndexes(sheet, axis)) {
    if (h < from) continue;
    if (h > to) break;
    if (h > start) out.push([start, h - 1]);
    start = h + 1;
  }
  if (start <= to) out.push([start, to]);
  return out;
}

/** The rectangles that make up a range once the hidden rows and columns are taken out (none when only hidden cells are in it). */
export function visibleBounds(sheet: Hiding, b: Bounds): Bounds[] {
  const rows = visibleRuns(sheet, "row", b.r1, b.r2);
  const cols = visibleRuns(sheet, "col", b.c1, b.c2);
  const out: Bounds[] = [];
  for (const [r1, r2] of rows) for (const [c1, c2] of cols) out.push({ r1, r2, c1, c2 });
  return out;
}

/** The rows (or columns) of the range that are not hidden, one by one. Fit for a range that is a few thousand long, not a whole column. */
export function visibleList(sheet: Hiding, axis: Axis, from: number, to: number): number[] {
  const out: number[] = [];
  for (const [a, z] of visibleRuns(sheet, axis, from, to)) for (let i = a; i <= z; i++) out.push(i);
  return out;
}

/**
 * The first row (or column) that is not hidden, going from `from` in a direction (1 down or right, -1 up or left), or null when
 * every one to the edge of the sheet is hidden. `from` itself counts.
 */
export function nearestVisible(sheet: Hiding, axis: Axis, from: number, dir: 1 | -1 = 1): number | null {
  const max = axis === "row" ? MAX_ROWS : MAX_COLS;
  const hidden = hiddenIndexes(sheet, axis);
  let n = Math.min(max, Math.max(1, from));
  if (!hidden.length) return n;
  const set = new Set(hidden);
  while (set.has(n)) {
    n += dir;
    if (n < 1 || n > max) return null;
  }
  return n;
}

/**
 * Where a cell is when it may not be hidden: itself, or the next visible cell to the right and below it, or failing that the
 * nearest one before it. A sheet cannot hide every row or column that matters here, so this only returns itself when nothing is visible.
 */
export function visiblePosition(sheet: Hiding, pos: { row: number; col: number }): { row: number; col: number } {
  const row = nearestVisible(sheet, "row", pos.row, 1) ?? nearestVisible(sheet, "row", pos.row, -1) ?? pos.row;
  const col = nearestVisible(sheet, "col", pos.col, 1) ?? nearestVisible(sheet, "col", pos.col, -1) ?? pos.col;
  return { row, col };
}

/**
 * The cells of the rows or columns, in order, that a paste of `count` rows (or columns) starting at `from` lands on: it skips
 * the hidden ones, so a paste of three columns over a hidden one goes to the three visible columns after `from`. Null when it
 * would run off the sheet.
 */
export function landing(sheet: Hiding, axis: Axis, from: number, count: number): number[] | null {
  const max = axis === "row" ? MAX_ROWS : MAX_COLS;
  const out: number[] = [];
  for (const [a, z] of visibleRuns(sheet, axis, from, max)) {
    for (let i = a; i <= z && out.length < count; i++) out.push(i);
    if (out.length >= count) break;
  }
  return out.length === count ? out : null;
}

/** What a selection works out, as the status bar shows it. */
export interface SelectionStatistics {
  /** Cells that hold something (numbers, text, errors). */
  count: number;
  /** Cells that hold a number. */
  numbers: number;
  sum: number;
  average: number | null;
  min: number | null;
  max: number | null;
}

/**
 * Count, sum, average, minimum and maximum of the cells in some ranges, leaving out cells in hidden rows and hidden columns the
 * way Excel's and Google Sheets' status bars do. A cell in two of the ranges counts once. `valueAt` gives the value shown at an
 * address. Null when there is nothing to show.
 */
export function selectionStatistics(sheet: Pick<Sheet, "rows" | "columns" | "cells">, ranges: readonly Bounds[], valueAt: (address: string) => Value): SelectionStatistics | null {
  let sum = 0;
  let numbers = 0;
  let count = 0;
  let min: number | null = null;
  let max: number | null = null;
  for (const address of Object.keys(sheet.cells)) {
    const p = parseCell(address);
    if (!p) continue;
    if (!ranges.some((b) => p.row >= b.r1 && p.row <= b.r2 && p.col >= b.c1 && p.col <= b.c2)) continue;
    if (cellHidden(sheet, p.row, p.col)) continue;
    const v = valueAt(address);
    if (v === null || v === undefined) continue;
    count++;
    if (typeof v === "number") {
      sum += v;
      numbers++;
      if (min === null || v < min) min = v;
      if (max === null || v > max) max = v;
    } else if (isError(v)) continue;
  }
  return count === 0 ? null : { count, numbers, sum, average: numbers ? sum / numbers : null, min, max };
}
