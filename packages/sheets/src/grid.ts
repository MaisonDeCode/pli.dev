import { MAX_COLS, MAX_ROWS, type Sheet } from "./model";
import type { Bounds, CellPos } from "./address";
import { hiddenIndexes } from "./visible";

/** What the keys step over: the hidden rows and columns of a sheet. Leave it out and nothing is skipped. */
export type Hiding = Pick<Sheet, "rows" | "columns">;

const NONE: ReadonlySet<number> = new Set();
const sets = new WeakMap<readonly number[], ReadonlySet<number>>();
function hiddenSet(h: Hiding | undefined, axis: "row" | "col"): ReadonlySet<number> {
  if (!h) return NONE;
  const list = hiddenIndexes(h, axis);
  if (!list.length) return NONE;
  let hit = sets.get(list);
  if (!hit) sets.set(list, (hit = new Set(list)));
  return hit;
}

/**
 * The first row (or column) after `n` going in `dir` that is inside `lo` to `hi` and not hidden, or null when there is none.
 * `n` itself is not looked at, and may be outside `lo` to `hi` (or hidden itself).
 */
function after(h: Hiding | undefined, axis: "row" | "col", n: number, dir: 1 | -1, lo: number, hi: number): number | null {
  const hidden = hiddenSet(h, axis);
  for (let i = n + dir; i >= lo && i <= hi; i += dir) if (!hidden.has(i)) return i;
  return null;
}

/**
 * What is selected in a grid: a rectangle from `anchor` to `focus`. The anchor is the active cell, where typing
 * goes; extending the selection moves the focus. Whole columns and rows are selected by spanning the sheet.
 */
export interface GridSelection {
  anchor: CellPos;
  focus: CellPos;
  /** The cell typing goes into, when it is not the anchor: Enter and Tab move it around inside the selection. */
  active?: CellPos;
  /** Other rectangles that are selected too (Ctrl+click), beside the one from anchor to focus. */
  more?: Bounds[];
}

export function activeCell(sel: GridSelection): CellPos {
  return sel.active ?? sel.anchor;
}

export type Direction = "up" | "down" | "left" | "right";

export function caret(pos: CellPos): GridSelection {
  return { anchor: pos, focus: pos };
}

/** Every selected rectangle: the extra ones, then the main one (from the anchor to the focus). */
export function selectionRanges(sel: GridSelection): Bounds[] {
  return [...(sel.more ?? []), selectionBounds(sel)];
}

/** The selection with the one just made added to it, as when Ctrl+clicking: what was selected stays selected. */
export function addRange(sel: GridSelection, next: GridSelection): GridSelection {
  return { ...next, more: [...selectionRanges(sel), ...(next.more ?? [])] };
}

export function inSelection(sel: GridSelection, row: number, col: number): boolean {
  return selectionRanges(sel).some((b) => row >= b.r1 && row <= b.r2 && col >= b.c1 && col <= b.c2);
}

export function selectionBounds(sel: GridSelection): Bounds {
  return {
    r1: Math.min(sel.anchor.row, sel.focus.row),
    c1: Math.min(sel.anchor.col, sel.focus.col),
    r2: Math.max(sel.anchor.row, sel.focus.row),
    c2: Math.max(sel.anchor.col, sel.focus.col),
  };
}

export function isSingleCell(sel: GridSelection): boolean {
  return sel.anchor.row === sel.focus.row && sel.anchor.col === sel.focus.col;
}

/**
 * The selection with its active cell moved off a hidden row or column: to the first cell inside the selection that is shown
 * (the selection itself doesn't change, since it can run over hidden cells). The same selection comes back when the active cell is shown.
 */
export function withShownActive(sel: GridSelection, hiding: Hiding | undefined): GridSelection {
  if (!hiding) return sel;
  const here = activeCell(sel);
  const rows = hiddenSet(hiding, "row");
  const cols = hiddenSet(hiding, "col");
  if (!rows.has(here.row) && !cols.has(here.col)) return sel;
  const b = selectionBounds(sel);
  const row = rows.has(here.row) ? after(hiding, "row", b.r1 - 1, 1, b.r1, b.r2) : here.row;
  const col = cols.has(here.col) ? after(hiding, "col", b.c1 - 1, 1, b.c1, b.c2) : here.col;
  if (row === null || col === null) return sel;
  return { ...sel, active: { row, col } };
}

export function wholeColumns(from: number, to: number, activeRow = 1, hiding?: Hiding): GridSelection {
  return withShownActive({ anchor: { row: activeRow, col: from }, focus: { row: MAX_ROWS, col: to } }, hiding);
}

export function wholeRows(from: number, to: number, activeCol = 1, hiding?: Hiding): GridSelection {
  return withShownActive({ anchor: { row: from, col: activeCol }, focus: { row: to, col: MAX_COLS } }, hiding);
}

export function selectAll(hiding?: Hiding): GridSelection {
  return withShownActive({ anchor: { row: 1, col: 1 }, focus: { row: MAX_ROWS, col: MAX_COLS } }, hiding);
}

export const spansColumns = (b: Bounds) => b.r1 === 1 && b.r2 === MAX_ROWS;
export const spansRows = (b: Bounds) => b.c1 === 1 && b.c2 === MAX_COLS;

const STEP: Record<Direction, [number, number]> = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };

function clampPos(row: number, col: number): CellPos {
  return { row: Math.min(MAX_ROWS, Math.max(1, row)), col: Math.min(MAX_COLS, Math.max(1, col)) };
}

/** The cell one step on from `pos` in a direction that is shown, or null at the edge of the sheet (or when everything beyond is hidden). */
function nextShown(pos: CellPos, dir: Direction, hiding: Hiding | undefined): CellPos | null {
  const [dr, dc] = STEP[dir];
  if (dr) {
    const row = after(hiding, "row", pos.row, dr as 1 | -1, 1, MAX_ROWS);
    return row === null ? null : { row, col: pos.col };
  }
  const col = after(hiding, "col", pos.col, dc as 1 | -1, 1, MAX_COLS);
  return col === null ? null : { row: pos.row, col };
}

/** One cell in a direction, staying on the sheet. With `hiding`, hidden rows and columns are stepped over (each step is a shown one). */
export function step(pos: CellPos, dir: Direction, amount = 1, hiding?: Hiding): CellPos {
  if (!hiding) {
    const [dr, dc] = STEP[dir];
    return clampPos(pos.row + dr * amount, pos.col + dc * amount);
  }
  let cur = pos;
  for (let i = 0; i < amount; i++) {
    const next = nextShown(cur, dir, hiding);
    if (!next) break;
    cur = next;
  }
  return cur;
}

/**
 * Where Ctrl+arrow goes, as in Excel: from a cell with something next to it in that direction, to the end of that
 * run of filled cells; otherwise to the next filled cell; otherwise to the edge of the sheet. With `hiding`, hidden rows and
 * columns aren't there: the run goes over them and the move ends on a shown cell.
 */
export function jump(pos: CellPos, dir: Direction, filled: (row: number, col: number) => boolean, hiding?: Hiding): CellPos {
  const at = (p: CellPos) => filled(p.row, p.col);
  const nx = (p: CellPos) => nextShown(p, dir, hiding);
  // The search is bounded by the sheet; callers' `filled` is cheap for the empty stretches (sparse lookups).
  let next = nx(pos);
  if (!next) return pos;
  if (at(pos) && at(next)) {
    for (let m = nx(next); m && at(m); m = nx(next)) next = m;
    return next;
  }
  let cur = next;
  while (!at(cur)) {
    const m = nx(cur);
    if (!m) break;
    cur = m;
  }
  return cur;
}

/** The selection after an arrow key: moves the active cell, or with `extend` the focus. */
export function moveSelection(sel: GridSelection, dir: Direction, options: { extend?: boolean; filled?: (row: number, col: number) => boolean; amount?: number; hiding?: Hiding } = {}): GridSelection {
  const from = options.extend ? sel.focus : sel.anchor;
  const to = options.filled ? jump(from, dir, options.filled, options.hiding) : step(from, dir, options.amount ?? 1, options.hiding);
  return options.extend ? { anchor: sel.anchor, focus: to } : caret(to);
}

/**
 * The selection after Enter (down) or Tab (right): the active cell moves, wrapping inside a multi-cell selection as in Excel.
 * With `hiding`, hidden rows and columns are skipped, inside the selection and outside it.
 */
export function advance(sel: GridSelection, dir: Direction, hiding?: Hiding): GridSelection {
  const here = activeCell(sel);
  if (isSingleCell(sel) && !sel.more?.length) return caret(step(here, dir, 1, hiding));
  const b = selectionBounds(sel);
  let { row, col } = here;
  // The first (and last) row and column inside the selection that are shown.
  const firstRow = after(hiding, "row", b.r1 - 1, 1, b.r1, b.r2);
  const lastRow = after(hiding, "row", b.r2 + 1, -1, b.r1, b.r2);
  const firstCol = after(hiding, "col", b.c1 - 1, 1, b.c1, b.c2);
  const lastCol = after(hiding, "col", b.c2 + 1, -1, b.c1, b.c2);
  if (firstRow === null || lastRow === null || firstCol === null || lastCol === null) return sel;
  if (dir === "down" || dir === "up") {
    const to = after(hiding, "row", row, dir === "down" ? 1 : -1, b.r1, b.r2);
    if (to !== null) row = to;
    else if (dir === "down") [row, col] = [firstRow, after(hiding, "col", col, 1, b.c1, b.c2) ?? firstCol];
    else [row, col] = [lastRow, after(hiding, "col", col, -1, b.c1, b.c2) ?? lastCol];
  } else {
    const to = after(hiding, "col", col, dir === "right" ? 1 : -1, b.c1, b.c2);
    if (to !== null) col = to;
    else if (dir === "right") [col, row] = [firstCol, after(hiding, "row", row, 1, b.r1, b.r2) ?? firstRow];
    else [col, row] = [lastCol, after(hiding, "row", row, -1, b.r1, b.r2) ?? lastRow];
  }
  return { ...sel, active: { row, col } };
}

/** Home: the first shown cell of the row (with `extend`, the focus goes there and the anchor stays; with `sheet`, Ctrl+Home goes to the first shown cell of the sheet). */
export function home(sel: GridSelection, options: { extend?: boolean; sheet?: boolean; hiding?: Hiding } = {}): GridSelection {
  const col = after(options.hiding, "col", 0, 1, 1, MAX_COLS) ?? 1;
  if (options.sheet) return caret({ row: after(options.hiding, "row", 0, 1, 1, MAX_ROWS) ?? 1, col });
  if (options.extend) return { anchor: sel.anchor, focus: { row: sel.focus.row, col } };
  return caret({ row: activeCell(sel).row, col });
}

/** Ctrl+End: the last cell the sheet uses (`used`, a row and column), or the nearest shown cell before it when that one is hidden. */
export function end(used: { r: number; c: number }, hiding?: Hiding): GridSelection {
  const row = Math.max(1, used.r);
  const col = Math.max(1, used.c);
  return caret({ row: hiddenSet(hiding, "row").has(row) ? after(hiding, "row", row, -1, 1, MAX_ROWS) ?? row : row, col: hiddenSet(hiding, "col").has(col) ? after(hiding, "col", col, -1, 1, MAX_COLS) ?? col : col });
}

const covers = (outer: Bounds, inner: Bounds) => inner.r1 >= outer.r1 && inner.r2 <= outer.r2 && inner.c1 >= outer.c1 && inner.c2 <= outer.c2;
const touches = (a: Bounds, b: Bounds) => a.r1 <= b.r2 && b.r1 <= a.r2 && a.c1 <= b.c2 && b.c1 <= a.c2;

/** A rectangle grown until it holds every merged range it touches. */
function growToMerges(b: Bounds, merges: readonly Bounds[]): Bounds {
  let out = b;
  for (let changed = true; changed; ) {
    changed = false;
    for (const m of merges) {
      if (touches(out, m) && !covers(out, m)) {
        out = { r1: Math.min(out.r1, m.r1), c1: Math.min(out.c1, m.c1), r2: Math.max(out.r2, m.r2), c2: Math.max(out.c2, m.c2) };
        changed = true;
      }
    }
  }
  return out;
}

/** The selection grown to take in every merged range it touches, as Excel selects a merged cell whole. The same selection comes back when nothing grows. */
export function expandToMerges(sel: GridSelection, merges: readonly Bounds[]): GridSelection {
  if (!merges.length) return sel;
  const b = selectionBounds(sel);
  const grown = growToMerges(b, merges);
  const more = sel.more?.map((m) => growToMerges(m, merges));
  const moreChanged = !!more && more.some((m, i) => m !== sel.more![i]);
  if (grown === b && !moreChanged) return sel;
  const { active: _active, ...rest } = sel;
  return grown === b
    ? { ...sel, ...(more ? { more } : {}) }
    : { ...rest, anchor: { row: grown.r1, col: grown.c1 }, focus: { row: grown.r2, col: grown.c2 }, ...(more ? { more } : {}) };
}

/**
 * Where the selection is for a move in `dir` when it is one merged range: at the cell just inside the edge it leaves by,
 * so the move steps out of the range instead of into it. Any other selection is returned as it is.
 */
export function leaveMerge(sel: GridSelection, dir: Direction, merges: readonly Bounds[]): GridSelection {
  if (sel.more?.length) return sel;
  const b = selectionBounds(sel);
  const m = merges.find((x) => x.r1 === b.r1 && x.r2 === b.r2 && x.c1 === b.c1 && x.c2 === b.c2);
  if (!m) return sel;
  return caret(dir === "down" ? { row: m.r2, col: m.c1 } : dir === "right" ? { row: m.r1, col: m.c2 } : { row: m.r1, col: m.c1 });
}
