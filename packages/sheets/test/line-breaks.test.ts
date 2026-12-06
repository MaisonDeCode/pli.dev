import { describe, expect, it } from "vitest";
import { SheetSession, createWorkbook } from "../src";

const make = () => new SheetSession(createWorkbook("t", ["Sheet1"]));
const cell = (s: SheetSession, address: string) => s.state.sheets[0]!.cells[address];

describe("a line break in a typed cell", () => {
  it("turns on Wrap text with wrapBreaks, in the same undo step as the text", () => {
    const s = make();
    s.setCell("Sheet1", "A1", "one\ntwo", { wrapBreaks: true });
    expect(cell(s, "A1")).toEqual({ v: "one\ntwo", s: { wrap: true } });
    s.undo();
    expect(cell(s, "A1")).toBeUndefined();
  });

  it("keeps the other style the cell has", () => {
    const s = make();
    s.setStyle("Sheet1", "A1", { bold: true });
    s.setCell("Sheet1", "A1", "one\ntwo", { wrapBreaks: true });
    expect(cell(s, "A1")?.s).toEqual({ bold: true, wrap: true });
  });

  it("does nothing without the option, as for data that is loaded", () => {
    const s = make();
    s.setCell("Sheet1", "A1", "one\ntwo");
    expect(cell(s, "A1")).toEqual({ v: "one\ntwo" });
  });

  it("leaves a cell alone that already says no wrapping, and formulas and one-line text", () => {
    const s = make();
    s.setStyle("Sheet1", "A1", { wrap: false });
    s.setCell("Sheet1", "A1", "one\ntwo", { wrapBreaks: true });
    expect(cell(s, "A1")?.s?.wrap).toBe(false);
    s.setCell("Sheet1", "A2", '="a"&CHAR(10)&"b"', { wrapBreaks: true });
    s.setCell("Sheet1", "A3", "plain", { wrapBreaks: true });
    expect(cell(s, "A2")?.s).toBeUndefined();
    expect(cell(s, "A3")?.s).toBeUndefined();
  });

  it("works for several cells at once", () => {
    const s = make();
    s.setCells("Sheet1", { A1: "a\nb", A2: "c" }, { wrapBreaks: true });
    expect(cell(s, "A1")?.s?.wrap).toBe(true);
    expect(cell(s, "A2")?.s).toBeUndefined();
  });
});
