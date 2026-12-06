import { describe, expect, it } from "vitest";
import { SheetSession, createWorkbook } from "../src";

const sessionWith = (column: (string | number | boolean | null)[], extra: Record<string, string | number> = {}) => {
  const s = new SheetSession(createWorkbook("t", ["Sheet1"]));
  s.setCell("Sheet1", "A1", "Heading");
  column.forEach((v, i) => v !== null && s.setCell("Sheet1", `A${i + 2}`, v));
  s.setCells("Sheet1", extra);
  s.setFilter("Sheet1", `A1:A${column.length + 1}`);
  return s;
};
const listed = (s: SheetSession) => s.filterValues("Sheet1", 1).map((v) => v.value);

describe("the values in a filter menu are in order", () => {
  it("puts numbers in order of their value, not of their digits", () => {
    const s = sessionWith([1, 100, 111, 2, 23, 3000000, 4]);
    expect(listed(s)).toEqual(["1", "2", "4", "23", "100", "111", "3000000"]);
  });

  it("goes by the whole number, with decimals and negatives", () => {
    const s = sessionWith([10, 9.5, -3, 0.25, 100, -20]);
    expect(listed(s)).toEqual(["-20", "-3", "0.25", "9.5", "10", "100"]);
  });

  it("orders numbers by value when they are shown with a format", () => {
    const s = sessionWith([1956, 79, 1038, 259.5]);
    s.setFormat("Sheet1", "A2:A5", "$#,##0.00");
    expect(listed(s)).toEqual(["$79.00", "$259.50", "$1,038.00", "$1,956.00"]);
  });

  it("counts a number once however many rows have it", () => {
    const s = sessionWith([2, 10, 2, 2]);
    expect(s.filterValues("Sheet1", 1)).toEqual([{ value: "2", count: 3 }, { value: "10", count: 1 }]);
  });

  it("puts text in alphabetical order whatever the capitals, after the numbers, with blanks last", () => {
    const s = sessionWith(["pear", 10, "Apple", null, 2, "banana"]);
    expect(listed(s)).toEqual(["2", "10", "Apple", "banana", "pear", ""]);
  });

  it("puts dates in the order of the calendar", () => {
    const s = sessionWith([45000, 44000, 46000]);
    s.setFormat("Sheet1", "A2:A4", "d mmm yyyy");
    // 44000, 45000 and 46000 are in cells A3, A2 and A4.
    expect(listed(s)).toEqual(["A3", "A2", "A4"].map((a) => s.display("Sheet1", a).text));
  });

  it("orders a table column the same way", () => {
    const s = new SheetSession(createWorkbook("t", ["Sheet1"]));
    s.setCells("Sheet1", { A1: "Qty", A2: 100, A3: 2, A4: 23, A5: 1 });
    s.createTable("Sheet1", "A1:A5", { name: "Items" });
    expect(s.tableFilterValues("Items", "Qty").map((v) => v.value)).toEqual(["1", "2", "23", "100"]);
  });
});

describe("sorting a filtered column", () => {
  it("sorts numbers by value, ascending and descending, and text alphabetically", () => {
    const s = sessionWith([100, 2, 23, 1]);
    s.sort("Sheet1", "A1:A5", { by: 1, descending: false, header: true });
    expect([2, 3, 4, 5].map((r) => s.value("Sheet1", `A${r}`))).toEqual([1, 2, 23, 100]);
    s.sort("Sheet1", "A1:A5", { by: 1, descending: true, header: true });
    expect([2, 3, 4, 5].map((r) => s.value("Sheet1", `A${r}`))).toEqual([100, 23, 2, 1]);
    const t = sessionWith(["pear", "Apple", "banana"]);
    t.sort("Sheet1", "A1:A4", { by: 1, descending: false, header: true });
    expect([2, 3, 4].map((r) => t.value("Sheet1", `A${r}`))).toEqual(["Apple", "banana", "pear"]);
  });
});
