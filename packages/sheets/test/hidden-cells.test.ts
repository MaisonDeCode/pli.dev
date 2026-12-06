import { describe, expect, it } from "vitest";
import { findMisspellings } from "../src/review";
import { SpellChecker, SheetSession, createWorkbook, parseHtmlTable, selectionStatistics, visibleBounds, landing, nearestVisible, type Bounds } from "../src";

/** A session with the given rows and columns hidden by hand on Sheet1. */
function make(options: { rows?: number[]; cols?: number[] } = {}) {
  const s = new SheetSession(createWorkbook("T", ["Sheet1", "Sheet2"]), { now: () => 45_000.5 });
  const hide = (sheet: string, rows: number[] = [], cols: number[] = []) => {
    const id = s.sheet(sheet).id;
    s.transact([
      ...rows.map((r) => ({ type: "set_size" as const, sheet: id, axis: "row" as const, index: r, hidden: true })),
      ...cols.map((c) => ({ type: "set_size" as const, sheet: id, axis: "col" as const, index: c, hidden: true })),
    ]);
  };
  hide("Sheet1", options.rows, options.cols);
  return { s, hide };
}
const grid = (s: SheetSession, sheet: string, range: string) => s.toText(sheet, range).split("\n").map((l) => l.split("\t"));
const whole = (s: SheetSession, sheet: string, bounds: Bounds) => {
  const out: string[][] = [];
  for (let r = bounds.r1; r <= bounds.r2; r++) {
    const row: string[] = [];
    for (let c = bounds.c1; c <= bounds.c2; c++) row.push(String(s.value(sheet, `${"ABCDEFGH"[c - 1]}${r}`) ?? ""));
    out.push(row);
  }
  return out;
};

describe("statistics of a selection", () => {
  it("leave out cells in hidden rows and hidden columns", () => {
    const { s } = make({ rows: [2], cols: [3] });
    s.setValues("Sheet1", "A1", [[1, 2, 100], [10, 20, 1000], [3, 4, 300]]);
    const sheet = s.sheet("Sheet1");
    const all = selectionStatistics(sheet, [{ r1: 1, c1: 1, r2: 3, c2: 3 }], (a) => s.value("Sheet1", a));
    expect(all).toMatchObject({ count: 4, numbers: 4, sum: 10, average: 2.5, min: 1, max: 4 });
  });

  it("count text and errors as filled, and numbers separately", () => {
    const { s } = make({ rows: [3] });
    s.setValues("Sheet1", "A1", [["a"], [5], [7]]);
    s.setCell("Sheet1", "A4", "=1/0");
    const stats = selectionStatistics(s.sheet("Sheet1"), [{ r1: 1, c1: 1, r2: 4, c2: 1 }], (a) => s.value("Sheet1", a));
    expect(stats).toMatchObject({ count: 3, numbers: 1, sum: 5, min: 5, max: 5 });
  });

  it("show nothing for a selection that is only hidden cells", () => {
    const { s } = make({ rows: [1, 2] });
    s.setValues("Sheet1", "A1", [[1], [2]]);
    expect(selectionStatistics(s.sheet("Sheet1"), [{ r1: 1, c1: 1, r2: 2, c2: 1 }], (a) => s.value("Sheet1", a))).toBeNull();
  });

  it("leave out the rows a filter hid", () => {
    const { s } = make();
    s.setValues("Sheet1", "A1", [["n"], [1], [2], [3]]);
    s.setFilter("Sheet1", "A1:A4");
    s.filterColumn("Sheet1", 1, ["1", "3"]);
    expect(selectionStatistics(s.sheet("Sheet1"), [{ r1: 2, c1: 1, r2: 4, c2: 1 }], (a) => s.value("Sheet1", a))).toMatchObject({ count: 2, sum: 4 });
  });
});

describe("worksheet functions and hidden rows", () => {
  it("SUBTOTAL 109 and AGGREGATE with a hidden-rows option leave hidden rows out; SUM and SUBTOTAL 9 keep them", () => {
    const { s } = make({ rows: [2] });
    s.setValues("Sheet1", "A1", [[1], [10], [100]]);
    s.setCell("Sheet1", "B1", "=SUM(A1:A3)");
    s.setCell("Sheet1", "B2", "=SUBTOTAL(9,A1:A3)");
    s.setCell("Sheet1", "B3", "=SUBTOTAL(109,A1:A3)");
    s.setCell("Sheet1", "B4", "=AGGREGATE(9,5,A1:A3)");
    s.setCell("Sheet1", "B5", "=AGGREGATE(9,4,A1:A3)");
    s.setCell("Sheet1", "B6", "=COUNT(A1:A3)");
    s.setCell("Sheet1", "B7", "=AGGREGATE(4,7,A1:A3)");
    s.setCell("Sheet1", "B8", "=AGGREGATE(14,5,A1:A3,1)");
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((n) => s.value("Sheet1", `B${n}`))).toEqual([111, 111, 101, 101, 111, 3, 100, 100]);
  });

  it("follow rows being hidden and shown", () => {
    const { s, hide } = make();
    s.setValues("Sheet1", "A1", [[1], [10], [100]]);
    s.setCell("Sheet1", "B1", "=AGGREGATE(9,5,A1:A3)");
    expect(s.value("Sheet1", "B1")).toBe(111);
    hide("Sheet1", [3]);
    expect(s.value("Sheet1", "B1")).toBe(11);
  });

  it("let AGGREGATE options 0 to 3 pass over cells that are subtotals themselves", () => {
    const { s } = make();
    s.setValues("Sheet1", "A1", [[1], [2]]);
    s.setCell("Sheet1", "A3", "=SUBTOTAL(9,A1:A2)");
    s.setCell("Sheet1", "B1", "=AGGREGATE(9,0,A1:A3)");
    s.setCell("Sheet1", "B2", "=AGGREGATE(9,4,A1:A3)");
    expect(s.value("Sheet1", "B1")).toBe(3);
    expect(s.value("Sheet1", "B2")).toBe(6);
  });

  it("do not change what a hidden column adds up to", () => {
    const { s } = make({ cols: [2] });
    s.setValues("Sheet1", "A1", [[1, 2, 4]]);
    s.setCell("Sheet1", "A2", "=SUBTOTAL(109,A1:C1)");
    expect(s.value("Sheet1", "A2")).toBe(7);
  });
});

describe("helpers", () => {
  it("cut a range into the rectangles that show", () => {
    const { s } = make({ rows: [2], cols: [2] });
    const parts = visibleBounds(s.sheet("Sheet1"), { r1: 1, c1: 1, r2: 3, c2: 3 });
    expect(parts).toEqual([
      { r1: 1, r2: 1, c1: 1, c2: 1 },
      { r1: 1, r2: 1, c1: 3, c2: 3 },
      { r1: 3, r2: 3, c1: 1, c2: 1 },
      { r1: 3, r2: 3, c1: 3, c2: 3 },
    ]);
    expect(visibleBounds(s.sheet("Sheet1"), { r1: 2, c1: 2, r2: 2, c2: 2 })).toEqual([]);
  });

  it("say where a paste of so many rows lands and the nearest cell that shows", () => {
    const { s } = make({ rows: [3, 4] });
    expect(landing(s.sheet("Sheet1"), "row", 2, 3)).toEqual([2, 5, 6]);
    expect(nearestVisible(s.sheet("Sheet1"), "row", 3)).toBe(5);
    expect(nearestVisible(s.sheet("Sheet1"), "row", 3, -1)).toBe(2);
  });
});

describe("copying", () => {
  it("takes only the cells that show, as text and as a table", () => {
    const { s } = make({ rows: [2], cols: [2] });
    s.setValues("Sheet1", "A1", [["a1", "b1", "c1"], ["a2", "b2", "c2"], ["a3", "b3", "c3"]]);
    expect(grid(s, "Sheet1", "A1:C3")).toEqual([["a1", "c1"], ["a3", "c3"]]);
    const t = parseHtmlTable(s.toHtml("Sheet1", "A1:C3"))!;
    expect(t.rows.map((r) => r.map((c) => c.text))).toEqual([["a1", "c1"], ["a3", "c3"]]);
  });

  it("takes the whole range when nothing in it is hidden", () => {
    const { s } = make({ rows: [9] });
    s.setValues("Sheet1", "A1", [["a", "b"], ["c", "d"]]);
    expect(grid(s, "Sheet1", "A1:B2")).toEqual([["a", "b"], ["c", "d"]]);
  });
});

describe("pasting text", () => {
  it("goes to the next columns that show, not into hidden ones", () => {
    const { s } = make({ cols: [2, 3] });
    const area = s.pasteText("Sheet1", "A1", "1\t2\t3\t4");
    expect(area).toBe("A1:F1");
    expect(whole(s, "Sheet1", { r1: 1, c1: 1, r2: 1, c2: 6 })).toEqual([["1", "", "", "2", "3", "4"]]);
    expect(s.value("Sheet1", "B1")).toBeNull();
    expect(s.value("Sheet1", "C1")).toBeNull();
  });

  it("goes to the next rows that show, including past rows a filter hid", () => {
    const { s } = make();
    s.setValues("Sheet1", "A1", [["h"], ["x"], ["y"], ["x"]]);
    s.setFilter("Sheet1", "A1:A4");
    s.filterColumn("Sheet1", 1, ["x"]);
    expect(s.sheet("Sheet1").rows?.["3"]?.hidden).toBe(true);
    s.pasteText("Sheet1", "A2", "p\nq");
    expect(s.value("Sheet1", "A2")).toBe("p");
    expect(s.value("Sheet1", "A3")).toBe("y");
    expect(s.value("Sheet1", "A4")).toBe("q");
  });

  it("is one undo step that puts everything back", () => {
    const { s } = make({ cols: [2] });
    s.pasteText("Sheet1", "A1", "1\t2\n3\t4");
    expect(s.value("Sheet1", "C2")).toBe(4);
    s.undo();
    expect(s.sheet("Sheet1").cells).toEqual({});
  });

  it("pastes as before when nothing is hidden under it", () => {
    const { s } = make({ cols: [5] });
    expect(s.pasteText("Sheet1", "A1", "1\t2\n3\t4")).toBe("A1:B2");
    expect(s.value("Sheet1", "B2")).toBe(4);
  });
});

describe("pasting an HTML table", () => {
  const html = "<table><tr><td>a</td><td>b</td><td>c</td></tr><tr><td>d</td><td>e</td><td>f</td></tr></table>";

  it("goes round hidden rows and columns", () => {
    const { s } = make({ rows: [2], cols: [2] });
    expect(s.pasteHtml("Sheet1", "A1", html)).toBe("A1:D3");
    expect(whole(s, "Sheet1", { r1: 1, c1: 1, r2: 3, c2: 4 })).toEqual([["a", "", "b", "c"], ["", "", "", ""], ["d", "", "e", "f"]]);
  });

  it("keeps working over hidden cells with a formula in the source cells' text", () => {
    const { s } = make({ cols: [2] });
    s.pasteHtml("Sheet1", "A1", "<table><tr><td>1</td><td>2</td></tr></table>");
    expect(s.value("Sheet1", "C1")).toBe(2);
    expect(s.value("Sheet1", "B1")).toBeNull();
  });
});

describe("pasting cells copied here", () => {
  it("lands the copied cells on the rows and columns that show, with formulas moved by the distance they really went", () => {
    const { s } = make({ cols: [3] });
    s.setValues("Sheet1", "A1", [[1, 2, 3], [4, 5, 6]]);
    s.setCell("Sheet1", "A3", "=A1+B1");
    s.copy({ sheet: "Sheet1", range: "A1:C3" }, { sheet: "Sheet2", at: "A1" });
    expect(grid(s, "Sheet2", "A1:B3")).toEqual([["1", "2"], ["4", "5"], ["3", ""]]);
    s.copy({ sheet: "Sheet1", range: "A1:C1" }, { sheet: "Sheet1", at: "E5" });
    expect([s.value("Sheet1", "E5"), s.value("Sheet1", "F5"), s.value("Sheet1", "G5")]).toEqual([1, 2, null]);
  });

  it("skips hidden destination columns and does not write into them", () => {
    const { s, hide } = make();
    hide("Sheet2", [], [2]);
    s.setValues("Sheet1", "A1", [[1, 2, 3]]);
    s.setValues("Sheet2", "B1", [["keep"]]);
    s.copy({ sheet: "Sheet1", range: "A1:C1" }, { sheet: "Sheet2", at: "A1" });
    expect([s.value("Sheet2", "A1"), s.value("Sheet2", "B1"), s.value("Sheet2", "C1"), s.value("Sheet2", "D1")]).toEqual([1, "keep", 2, 3]);
  });

  it("shifts a formula by the distance its cell moved, not by the distance of its neighbours", () => {
    const { s } = make({ rows: [2] });
    s.setValues("Sheet1", "A1", [[1], [2], [3]]);
    s.setCell("Sheet1", "B3", "=A3");
    s.copy({ sheet: "Sheet1", range: "A1:B3" }, { sheet: "Sheet2", at: "D1" });
    // rows 1 and 3 land on rows 1 and 2: B3's formula moved up by one row and over by three columns
    expect(s.cell("Sheet2", "E2")?.f).toBe("D2");
    expect(s.value("Sheet2", "D2")).toBe(3);
  });

  it("with a cut empties only the cells that were cut", () => {
    const { s } = make({ rows: [2] });
    s.setValues("Sheet1", "A1", [["a"], ["hidden"], ["c"]]);
    s.move({ sheet: "Sheet1", range: "A1:A3" }, { sheet: "Sheet2", at: "C1" });
    expect([s.value("Sheet2", "C1"), s.value("Sheet2", "C2"), s.value("Sheet2", "C3")]).toEqual(["a", "c", null]);
    expect([s.value("Sheet1", "A1"), s.value("Sheet1", "A2"), s.value("Sheet1", "A3")]).toEqual([null, "hidden", null]);
  });

  it("is one undo step", () => {
    const { s } = make({ cols: [2] });
    s.setValues("Sheet1", "A1", [[1, 2, 3]]);
    s.copy({ sheet: "Sheet1", range: "A1:C1" }, { sheet: "Sheet1", at: "A3" });
    s.undo();
    expect(s.cell("Sheet1", "A3")).toBeUndefined();
  });

  it("pastes values onto the cells that show", () => {
    const { s, hide } = make();
    hide("Sheet2", [2]);
    s.setValues("Sheet1", "A1", [[1], [2], [3]]);
    s.setCell("Sheet1", "A4", "=A1+A2");
    s.pasteValues({ sheet: "Sheet1", range: "A1:A4" }, { sheet: "Sheet2", at: "A1" });
    expect([1, 2, 3, 4].map((n) => s.value("Sheet2", `A${n}`))).toEqual([1, null, 2, 3]);
    expect(s.value("Sheet2", "A5")).toBe(3);
  });
});

describe("filling", () => {
  it("down copies the first cell that shows and leaves hidden rows alone", () => {
    const { s } = make({ rows: [2] });
    s.setValues("Sheet1", "A1", [[5], ["hidden"], [0], [0]]);
    s.fill("Sheet1", "A1:A4", "down");
    expect([1, 2, 3, 4].map((n) => s.value("Sheet1", `A${n}`))).toEqual([5, "hidden", 5, 5]);
  });

  it("right leaves hidden columns alone, and moves formulas by the distance", () => {
    const { s } = make({ cols: [2] });
    s.setValues("Sheet1", "A1", [[1]]);
    s.setCell("Sheet1", "A2", "=A1");
    s.fill("Sheet1", "A1:C2", "right");
    expect(s.cell("Sheet1", "B2")).toBeUndefined();
    expect(s.value("Sheet1", "C1")).toBe(1);
    expect(s.cell("Sheet1", "C2")?.f).toBe("C1");
  });

  it("with the fill handle carries a series over hidden rows without gaps", () => {
    const { s } = make({ rows: [4] });
    s.setValues("Sheet1", "A1", [[1], [2]]);
    s.autofill("Sheet1", "A1:A2", "A1:A6");
    expect([1, 2, 3, 4, 5, 6].map((n) => s.value("Sheet1", `A${n}`))).toEqual([1, 2, 3, null, 4, 5]);
  });
});

describe("the lists of a filter", () => {
  it("count the rows that show, and the rows the column's own filter hid, but not rows hidden by hand or by another column", () => {
    const { s, hide } = make();
    s.setValues("Sheet1", "A1", [["kind", "size"], ["x", "S"], ["x", "L"], ["y", "S"], ["x", "S"], ["y", "L"]]);
    s.setFilter("Sheet1", "A1:B6");
    expect(s.filterValues("Sheet1", 1)).toEqual([{ value: "x", count: 3 }, { value: "y", count: 2 }]);
    hide("Sheet1", [2]);
    expect(s.filterValues("Sheet1", 1)).toEqual([{ value: "x", count: 2 }, { value: "y", count: 2 }]);
    // another column's filter hides rows 3 and 6 (size L)
    s.filterColumn("Sheet1", 2, ["S"]);
    expect(s.filterValues("Sheet1", 1)).toEqual([{ value: "x", count: 2 }, { value: "y", count: 1 }]);
    // the column's own filter keeps the values it hides in its list
    s.filterColumn("Sheet1", 1, ["x"]);
    expect(s.filterValues("Sheet1", 1).map((v) => [v.value, v.count])).toEqual([["x", 2], ["y", 1]]);
  });

  it("do the same for a table", () => {
    const { s, hide } = make();
    s.setValues("Sheet1", "A1", [["kind"], ["x"], ["x"], ["y"]]);
    s.createTable("Sheet1", "A1:A4", { name: "Kinds" });
    hide("Sheet1", [2]);
    expect(s.tableFilterValues("Kinds", "kind")).toEqual([{ value: "x", count: 1 }, { value: "y", count: 1 }]);
  });

  it("count dates the same way", () => {
    const { s, hide } = make();
    s.setValues("Sheet1", "A1", [["d"], [45_000], [45_001], [45_001]]);
    s.setFormat("Sheet1", "A2:A4", "yyyy-mm-dd");
    s.setFilter("Sheet1", "A1:A4");
    const total = (tree: NonNullable<ReturnType<SheetSession["filterDateTree"]>>) => tree.nodes.reduce((n, x) => n + x.count, 0);
    expect(total(s.filterDateTree("Sheet1", 1)!)).toBe(3);
    hide("Sheet1", [4]);
    expect(total(s.filterDateTree("Sheet1", 1)!)).toBe(2);
  });
});

describe("sorting", () => {
  it("leaves hidden rows where they are and orders the rows that show among themselves", () => {
    const { s } = make({ rows: [2] });
    s.setValues("Sheet1", "A1", [[3], [99], [1], [2]]);
    s.sort("Sheet1", "A1:A4", { by: 1 });
    expect([1, 2, 3, 4].map((n) => s.value("Sheet1", `A${n}`))).toEqual([1, 99, 2, 3]);
  });

  it("sorts everything when nothing is hidden", () => {
    const { s } = make();
    s.setValues("Sheet1", "A1", [[3], [1], [2]]);
    s.sort("Sheet1", "A1:A3", { by: 1 });
    expect([1, 2, 3].map((n) => s.value("Sheet1", `A${n}`))).toEqual([1, 2, 3]);
  });
});

describe("spelling", () => {
  it("does not offer words in hidden rows and columns", () => {
    const { s } = make({ rows: [2], cols: [2] });
    s.setValues("Sheet1", "A1", [["teh", "teh"], ["teh", "teh"]]);
    const found = findMisspellings(s, new SpellChecker(["the"]), { sheet: "Sheet1" });
    expect(found.map((m) => m.address)).toEqual(["A1"]);
  });
});

describe("hiding and showing", () => {
  it("hides and shows rows and columns as one undo step each", () => {
    const { s } = make();
    s.setRowsHidden("Sheet1", 2, 4);
    s.setColumnsHidden("Sheet1", 3, 3);
    expect(s.sheet("Sheet1").rows?.["3"]?.hidden).toBe(true);
    expect(s.sheet("Sheet1").columns?.C?.hidden).toBe(true);
    s.setRowsHidden("Sheet1", 3, 3, false);
    expect(s.sheet("Sheet1").rows?.["3"]?.hidden).toBeUndefined();
    expect(s.sheet("Sheet1").rows?.["2"]?.hidden).toBe(true);
    s.undo();
    expect(s.sheet("Sheet1").rows?.["3"]?.hidden).toBe(true);
    expect(() => s.setRowsHidden("Sheet1", 1, 20_000)).toThrow(/10,000/);
  });
});
