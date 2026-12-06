import type { Bounds, CellPos } from "./address";
import { activeCell, selectionRanges, type GridSelection } from "./grid";

const meets = (a: Bounds, b: Bounds) => a.r1 <= b.r2 && b.r1 <= a.r2 && a.c1 <= b.c2 && b.c1 <= a.c2;
const holds = (b: Bounds, p: CellPos) => p.row >= b.r1 && p.row <= b.r2 && p.col >= b.c1 && p.col <= b.c2;

/**
 * What is left of a rectangle once another is taken out of it: up to four rectangles (above, left, right, below),
 * none of them overlapping. The same rectangle comes back, as the only one, when the two do not meet.
 */
export function subtractBounds(from: Bounds, cut: Bounds): Bounds[] {
  if (!meets(from, cut)) return [from];
  const out: Bounds[] = [];
  const r1 = Math.max(from.r1, cut.r1);
  const r2 = Math.min(from.r2, cut.r2);
  if (from.r1 < cut.r1) out.push({ r1: from.r1, r2: cut.r1 - 1, c1: from.c1, c2: from.c2 });
  if (from.c1 < cut.c1) out.push({ r1, r2, c1: from.c1, c2: cut.c1 - 1 });
  if (from.c2 > cut.c2) out.push({ r1, r2, c1: cut.c2 + 1, c2: from.c2 });
  if (from.r2 > cut.r2) out.push({ r1: cut.r2 + 1, r2: from.r2, c1: from.c1, c2: from.c2 });
  return out;
}

/** Whether every cell of `area` is selected, whether by one range or by several side by side. */
export function selectionCovers(sel: GridSelection, area: Bounds): boolean {
  let rest: Bounds[] = [area];
  for (const range of selectionRanges(sel)) {
    rest = rest.flatMap((piece) => subtractBounds(piece, range));
    if (!rest.length) return true;
  }
  return false;
}

/**
 * The selection with an area taken out of it, as when Ctrl+clicking a cell, row or column that is already selected.
 * A range the area cuts into is split into the rectangles that remain, so nothing else changes. The active cell stays
 * where it is when it is still selected, otherwise it moves to the corner of the range that is left to type into.
 * A selection that is nothing but the area keeps its cell, as in Excel, so there is always one active cell: the
 * selection comes back as it was, and so it does when the area is not part of it at all.
 */
export function removeFromSelection(sel: GridSelection, area: Bounds): GridSelection {
  const ranges = selectionRanges(sel);
  if (!ranges.some((r) => meets(r, area))) return sel;
  const left = ranges.flatMap((r) => subtractBounds(r, area));
  if (!left.length) return sel;
  const active = activeCell(sel);
  const stays = left.some((b) => holds(b, active));
  const main = ranges[ranges.length - 1]!;
  if (left.includes(main)) {
    // The range holding the anchor and focus was not touched, so it keeps its direction and its active cell.
    const more = left.filter((b) => b !== main);
    return { anchor: sel.anchor, focus: sel.focus, ...(stays && sel.active ? { active: sel.active } : {}), ...(more.length ? { more } : {}) };
  }
  // The main range was cut: the one holding the active cell becomes the main one, else the last that is left.
  const next = [...left].reverse().find((b) => holds(b, active)) ?? left[left.length - 1]!;
  const corner = { row: next.r1, col: next.c1 };
  const keep = stays && !(active.row === corner.row && active.col === corner.col);
  const more = left.filter((b) => b !== next);
  return { anchor: corner, focus: { row: next.r2, col: next.c2 }, ...(keep ? { active } : {}), ...(more.length ? { more } : {}) };
}
