import { describe, expect, it } from "vitest";
import { MAX_COLS, MAX_ROWS, activeCell, addRange, caret, inSelection, removeFromSelection, selectionBounds, selectionCovers, selectionRanges, subtractBounds, wholeColumns, wholeRows, type GridSelection } from "../src";

const at = (row: number, col: number) => ({ row, col });
const box = (r1: number, c1: number, r2: number, c2: number) => ({ r1, c1, r2, c2 });
const cell = (row: number, col: number) => box(row, col, row, col);
const range = (r1: number, c1: number, r2: number, c2: number): GridSelection => ({ anchor: at(r1, c1), focus: at(r2, c2) });

/** Every cell selected in a small window, as text, so a split can be read as a picture. */
function picture(sel: GridSelection, rows = 6, cols = 6) {
  const lines: string[] = [];
  for (let r = 1; r <= rows; r++) lines.push(Array.from({ length: cols }, (_, c) => (inSelection(sel, r, c + 1) ? "x" : ".")).join(""));
  return lines.join("\n");
}

describe("subtractBounds", () => {
  it("gives the range back when the two do not meet", () => {
    const from = box(1, 1, 3, 3);
    expect(subtractBounds(from, cell(5, 5))).toEqual([from]);
    expect(subtractBounds(from, cell(5, 5))[0]).toBe(from);
  });

  it("leaves nothing when the cut covers it, and four rectangles when the cut is in the middle", () => {
    expect(subtractBounds(box(2, 2, 3, 3), box(1, 1, 5, 5))).toEqual([]);
    const pieces = subtractBounds(box(1, 1, 5, 5), cell(3, 3));
    expect(pieces).toHaveLength(4);
    const cells = pieces.reduce((n, b) => n + (b.r2 - b.r1 + 1) * (b.c2 - b.c1 + 1), 0);
    expect(cells).toBe(24);
  });

  it("splits a whole sheet by a row or a column without walking its cells", () => {
    expect(subtractBounds(box(1, 1, MAX_ROWS, MAX_COLS), box(4, 1, 4, MAX_COLS))).toEqual([box(1, 1, 3, MAX_COLS), box(5, 1, MAX_ROWS, MAX_COLS)]);
    expect(subtractBounds(box(1, 1, MAX_ROWS, 5), box(1, 3, MAX_ROWS, 3))).toEqual([box(1, 1, MAX_ROWS, 2), box(1, 4, MAX_ROWS, 5)]);
  });
});

describe("selectionCovers", () => {
  it("is true for a cell inside one range, or an area made of several side by side", () => {
    const sel = addRange(range(1, 1, 2, 2), range(1, 3, 2, 4));
    expect(selectionCovers(sel, cell(1, 2))).toBe(true);
    expect(selectionCovers(sel, box(1, 1, 2, 4))).toBe(true);
    expect(selectionCovers(sel, box(1, 1, 3, 4))).toBe(false);
    expect(selectionCovers(caret(at(1, 1)), cell(1, 2))).toBe(false);
  });

  it("is false for a row that is only partly selected", () => {
    expect(selectionCovers(range(2, 1, 2, 3), box(2, 1, 2, MAX_COLS))).toBe(false);
    expect(selectionCovers(wholeRows(2, 4), box(3, 1, 3, MAX_COLS))).toBe(true);
  });
});

describe("removeFromSelection", () => {
  it("takes a cell out of several selected cells", () => {
    const sel = addRange(addRange(caret(at(1, 1)), caret(at(3, 3))), caret(at(5, 5)));
    const next = removeFromSelection(sel, cell(3, 3));
    expect(selectionRanges(next)).toEqual([cell(1, 1), cell(5, 5)]);
    expect(next.more).toEqual([cell(1, 1)]);
    // the last cell added is the active one, and it is still there
    expect(activeCell(next)).toEqual(at(5, 5));
  });

  it("moves the active cell to a cell that is still selected when it is the one taken out", () => {
    const sel = addRange(addRange(caret(at(1, 1)), caret(at(3, 3))), caret(at(5, 5)));
    const next = removeFromSelection(sel, cell(5, 5));
    expect(selectionRanges(next)).toEqual([cell(1, 1), cell(3, 3)]);
    expect(activeCell(next)).toEqual(at(3, 3));
    expect(inSelection(next, 5, 5)).toBe(false);
  });

  it("splits a range around a cell taken from its middle, and nothing else changes", () => {
    const sel = addRange(range(1, 1, 5, 5), caret(at(8, 8)));
    const next = removeFromSelection(sel, cell(3, 3));
    expect(picture(next, 5, 5)).toBe(["xxxxx", "xxxxx", "xx.xx", "xxxxx", "xxxxx"].join("\n"));
    expect(inSelection(next, 8, 8)).toBe(true);
    // the cell that was last picked is still active
    expect(activeCell(next)).toEqual(at(8, 8));
  });

  it("keeps the direction of the main range when something else is cut", () => {
    const sel = addRange(range(1, 1, 2, 2), { anchor: at(6, 6), focus: at(4, 4) });
    const next = removeFromSelection(sel, cell(1, 1));
    expect(next.anchor).toEqual(at(6, 6));
    expect(next.focus).toEqual(at(4, 4));
    expect(picture(next, 6, 6)).toBe([".x....", "xx....", "......", "...xxx", "...xxx", "...xxx"].join("\n"));
  });

  it("splits the main range and makes the piece holding the active cell the main one", () => {
    const sel = range(2, 2, 4, 4);
    const next = removeFromSelection(addRange(caret(at(9, 9)), sel), cell(3, 3));
    expect(picture(next, 4, 4)).toBe(["....", ".xxx", ".x.x", ".xxx"].join("\n"));
    expect(inSelection(next, 9, 9)).toBe(true);
    // the active cell was B2, the corner of the range, and is still there
    expect(activeCell(next)).toEqual(at(2, 2));
    expect(selectionBounds(next)).toEqual(box(2, 2, 2, 4));
  });

  it("keeps the active cell when it is inside a piece that is not the first one", () => {
    const sel: GridSelection = { anchor: at(1, 1), focus: at(3, 3), active: at(3, 3) };
    const next = removeFromSelection(sel, cell(1, 1));
    expect(inSelection(next, 1, 1)).toBe(false);
    expect(activeCell(next)).toEqual(at(3, 3));
    expect(inSelection(next, 3, 3)).toBe(true);
  });

  it("takes a whole row out of a selection of rows, and a whole column out of a selection of columns", () => {
    const rows = removeFromSelection(wholeRows(3, 6), box(4, 1, 4, MAX_COLS));
    expect(selectionRanges(rows)).toEqual([box(5, 1, 6, MAX_COLS), box(3, 1, 3, MAX_COLS)]);
    expect(activeCell(rows)).toEqual(at(3, 1));
    expect([3, 4, 5, 6].map((r) => inSelection(rows, r, 7))).toEqual([true, false, true, true]);
    const cols = removeFromSelection(wholeColumns(2, 4), box(1, 3, MAX_ROWS, 3));
    expect([1, 2, 3, 4, 5].map((c) => inSelection(cols, 9, c))).toEqual([false, true, false, true, false]);
  });

  it("takes a row out of cells chosen with it", () => {
    const sel = addRange(wholeRows(2, 2), caret(at(7, 3)));
    const next = removeFromSelection(sel, box(2, 1, 2, MAX_COLS));
    expect(selectionRanges(next)).toEqual([cell(7, 3)]);
    expect(next.more).toBeUndefined();
  });

  it("leaves a selection that is only what is taken out as it was, so there is still one active cell", () => {
    const one = caret(at(3, 3));
    expect(removeFromSelection(one, cell(3, 3))).toBe(one);
    const rows = wholeRows(2, 2);
    expect(removeFromSelection(rows, box(2, 1, 2, MAX_COLS))).toBe(rows);
    const same = addRange(caret(at(3, 3)), caret(at(3, 3)));
    expect(removeFromSelection(same, cell(3, 3))).toBe(same);
  });

  it("returns the selection when the area is not in it", () => {
    const sel = addRange(caret(at(1, 1)), caret(at(2, 2)));
    expect(removeFromSelection(sel, cell(4, 4))).toBe(sel);
  });

  it("takes a merged area out whole", () => {
    const sel = addRange(range(1, 1, 3, 3), caret(at(8, 8)));
    const next = removeFromSelection(sel, box(2, 2, 3, 3));
    expect([[2, 2], [2, 3], [3, 2], [3, 3]].some(([r, c]) => inSelection(next, r!, c!))).toBe(false);
    expect(inSelection(next, 1, 3)).toBe(true);
  });

  it("does not hand back a selection with no rectangles, or one whose ranges overlap the removed area", () => {
    // the same cell picked twice (Ctrl+click then Ctrl+click again before it is let go) goes entirely
    const sel = addRange(addRange(caret(at(1, 1)), caret(at(4, 4))), caret(at(4, 4)));
    const next = removeFromSelection(sel, cell(4, 4));
    expect(selectionRanges(next)).toEqual([cell(1, 1)]);
    expect(activeCell(next)).toEqual(at(1, 1));
  });
});
