import { describe, expect, it } from "vitest";
import { MAX_COLS, MAX_ROWS, SheetSession, advance, caret, createWorkbook, endSelection, homeSelection, jump, moveSelection, selectAll, step, wholeColumns, wholeRows, withShownActive, activeCell, type Hiding } from "../src";

/** A sheet with rows 3 and 4 hidden and column C hidden. */
function hidden(rows: number[] = [3, 4], cols: number[] = [3]) {
  const s = new SheetSession(createWorkbook("t", ["Sheet1"]));
  const id = s.sheet("Sheet1").id;
  s.transact([...rows.map((r) => ({ type: "set_size" as const, sheet: id, axis: "row" as const, index: r, hidden: true })), ...cols.map((c) => ({ type: "set_size" as const, sheet: id, axis: "col" as const, index: c, hidden: true }))]);
  return { s, sheet: s.sheet("Sheet1") as Hiding & ReturnType<SheetSession["sheet"]> };
}
const at = (row: number, col: number) => ({ row, col });

describe("moving over hidden rows and columns", () => {
  it("steps over hidden rows and columns one shown cell at a time", () => {
    const { sheet } = hidden();
    expect(step(at(2, 2), "down", 1, sheet)).toEqual(at(5, 2));
    expect(step(at(5, 2), "up", 1, sheet)).toEqual(at(2, 2));
    expect(step(at(2, 2), "right", 1, sheet)).toEqual(at(2, 4));
    expect(step(at(2, 4), "left", 1, sheet)).toEqual(at(2, 2));
    expect(step(at(2, 2), "down", 3, sheet)).toEqual(at(7, 2));
    // no hiding given: the old behaviour
    expect(step(at(2, 2), "down")).toEqual(at(3, 2));
  });

  it("stays put when everything beyond is hidden or off the sheet", () => {
    const { sheet } = hidden([2, 3, 4], []);
    expect(step(at(1, 1), "down", 1, sheet)).toEqual(at(5, 1));
    expect(step(at(1, 1), "up", 1, sheet)).toEqual(at(1, 1));
    expect(step(at(MAX_ROWS, 1), "down", 1, sheet)).toEqual(at(MAX_ROWS, 1));
  });

  it("moves the whole page by shown rows", () => {
    const { sheet } = hidden();
    expect(moveSelection(caret(at(1, 1)), "down", { amount: 4, hiding: sheet }).anchor).toEqual(at(7, 1));
  });

  it("extends a range from its focus over hidden rows", () => {
    const { sheet } = hidden();
    const sel = moveSelection(caret(at(2, 2)), "down", { extend: true, hiding: sheet });
    expect(sel.anchor).toEqual(at(2, 2));
    expect(sel.focus).toEqual(at(5, 2));
  });

  it("Ctrl+arrow goes over hidden cells and ends on a shown one", () => {
    const { s, sheet } = hidden();
    s.setValues("Sheet1", "A1", [["x"], ["x"], ["x"], ["x"], ["x"], ["x"], [null], ["y"]]);
    const filled = (r: number, c: number) => c === 1 && !!s.cell("Sheet1", `A${r}`);
    // the run A1:A6 ends at A6 (A3 and A4 are hidden but do not break it)
    expect(jump(at(1, 1), "down", filled, sheet)).toEqual(at(6, 1));
    // from the end of the run, to the next filled cell
    expect(jump(at(6, 1), "down", filled, sheet)).toEqual(at(8, 1));
    // a run that ends on a hidden cell ends on the last shown one before it
    s.setValues("Sheet1", "A1", [["x"], ["x"], ["x"], ["x"], [null]]);
    expect(jump(at(1, 1), "down", filled, sheet)).toEqual(at(2, 1));
    // sideways, over hidden column C
    s.setValues("Sheet1", "A10", [["a", "b", "c", "d", null, "e"]]);
    const across = (r: number, c: number) => r === 10 && c <= 4 && c >= 1;
    expect(jump(at(10, 1), "right", across, sheet)).toEqual(at(10, 4));
  });

  it("Ctrl+arrow to the edge of the sheet lands on a shown cell", () => {
    const { sheet } = hidden([MAX_ROWS], [MAX_COLS]);
    const none = () => false;
    expect(jump(at(1, 1), "down", none, sheet)).toEqual(at(MAX_ROWS - 1, 1));
    expect(jump(at(1, 1), "right", none, sheet)).toEqual(at(1, MAX_COLS - 1));
  });

  it("Enter and Tab skip hidden rows and columns, and wrap inside a selection without visiting them", () => {
    const { sheet } = hidden();
    expect(activeCell(advance(caret(at(2, 2)), "down", sheet))).toEqual(at(5, 2));
    expect(activeCell(advance(caret(at(5, 2)), "up", sheet))).toEqual(at(2, 2));
    expect(activeCell(advance(caret(at(2, 2)), "right", sheet))).toEqual(at(2, 4));
    expect(activeCell(advance(caret(at(2, 4)), "left", sheet))).toEqual(at(2, 2));
    // inside B2:D5 (rows 3 and 4, column C hidden) only B2, D2, B5, D5 are shown
    const range = { anchor: at(2, 2), focus: at(5, 4) };
    const order: { row: number; col: number }[] = [];
    let sel = { ...range, active: at(2, 2) };
    for (let i = 0; i < 4; i++) {
      sel = advance(sel, "right", sheet) as typeof sel;
      order.push(activeCell(sel));
    }
    expect(order).toEqual([at(2, 4), at(5, 2), at(5, 4), at(2, 2)]);
    sel = { ...range, active: at(2, 2) };
    sel = advance(sel, "down", sheet) as typeof sel;
    expect(activeCell(sel)).toEqual(at(5, 2));
    sel = advance(sel, "down", sheet) as typeof sel;
    expect(activeCell(sel)).toEqual(at(2, 4));
    sel = advance(sel, "up", sheet) as typeof sel;
    expect(activeCell(sel)).toEqual(at(5, 2));
  });

  it("selecting everything or whole columns or rows keeps the active cell on a shown cell", () => {
    const { sheet } = hidden([1], [1]);
    expect(activeCell(selectAll(sheet))).toEqual(at(2, 2));
    expect(selectAll(sheet).anchor).toEqual(at(1, 1));
    expect(activeCell(wholeColumns(1, 2, 1, sheet))).toEqual(at(2, 2));
    expect(activeCell(wholeRows(1, 2, 1, sheet))).toEqual(at(1, 2).row === 1 ? at(2, 2) : at(2, 2));
    expect(activeCell(selectAll())).toEqual(at(1, 1));
    // a selection whose active cell is shown is returned as it is
    const sel = caret(at(2, 2));
    expect(withShownActive(sel, sheet)).toBe(sel);
  });

  it("Home and Ctrl+Home go to the first shown column and cell, Ctrl+End to the last shown used cell", () => {
    const { sheet } = hidden([1, 9], [1]);
    expect(homeSelection(caret(at(5, 6)), { hiding: sheet }).anchor).toEqual(at(5, 2));
    expect(homeSelection(caret(at(5, 6)), { sheet: true, hiding: sheet }).anchor).toEqual(at(2, 2));
    const extended = homeSelection({ anchor: at(5, 6), focus: at(7, 6) }, { extend: true, hiding: sheet });
    expect(extended.anchor).toEqual(at(5, 6));
    expect(extended.focus).toEqual(at(7, 2));
    expect(endSelection({ r: 9, c: 3 }, sheet).anchor).toEqual(at(8, 3));
    expect(endSelection({ r: 0, c: 0 }).anchor).toEqual(at(1, 1));
  });
});

describe("find and replace leave hidden cells alone", () => {
  it("does not find or replace text in hidden rows and columns", () => {
    const { s } = hidden([3], [3]);
    s.setValues("Sheet1", "A1", [["cat", "cat", "cat"], ["cat", "cat", "cat"], ["cat", "cat", "cat"]]);
    const found = s.find({ text: "cat", scope: { sheet: "Sheet1" } }).map((f) => f.address);
    expect(found).toEqual(["A1", "B1", "A2", "B2"]);
    const done = s.replace({ text: "cat", scope: { sheet: "Sheet1" } }, "dog");
    expect(done.cells).toBe(4);
    expect(s.display("Sheet1", "C1").text).toBe("cat");
    expect(s.display("Sheet1", "A3").text).toBe("cat");
    expect(s.display("Sheet1", "B2").text).toBe("dog");
  });
});
