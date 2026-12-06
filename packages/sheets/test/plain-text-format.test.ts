import { describe, expect, it } from "vitest";
import { SheetSession, createWorkbook, formatValue } from "../src";

describe("a number in a cell formatted as Plain text", () => {
  it("still shows, as it did before the format", () => {
    expect(formatValue(100, "@").text).toBe("100");
    expect(formatValue(2.5, "@").text).toBe("2.5");
    expect(formatValue(-3, "@").text).toBe("-3");
    expect(formatValue(3000000, "@").text).toBe("3000000");
    expect(formatValue(0, "@").text).toBe("0");
  });

  it("shows as General under a text format with words around the @", () => {
    expect(formatValue(5, '@" kg"').text).toBe("5");
  });

  it("leaves text and other number formats alone", () => {
    expect(formatValue("abc", "@").text).toBe("abc");
    expect(formatValue("abc", '@" kg"').text).toBe("abc kg");
    expect(formatValue(1234.5, "#,##0.00").text).toBe("1,234.50");
    expect(formatValue(5, "0;@").text).toBe("5");
    expect(formatValue(0.25, "0%").text).toBe("25%");
  });

  it("is turned into text by choosing Plain text, so it keeps showing what it showed", () => {
    const s = new SheetSession(createWorkbook("t", ["Sheet1"]));
    s.setCells("Sheet1", { A1: "N", A2: 100, A3: 2, A4: 23, A5: "word" });
    s.setFilter("Sheet1", "A1:A5");
    s.sort("Sheet1", "A1:A5", { by: 1, descending: false, header: true });
    s.setFormat("Sheet1", "A2:A5", "@");
    const shown = [2, 3, 4, 5].map((r) => s.display("Sheet1", `A${r}`).text);
    expect(shown).toEqual(["2", "23", "100", "word"]);
    expect([2, 3, 4, 5].map((r) => s.value("Sheet1", `A${r}`))).toEqual(["2", "23", "100", "word"]);
    // Changing back to General leaves the text as it is.
    s.setFormat("Sheet1", "A2:A5", null);
    expect([2, 3, 4, 5].map((r) => s.display("Sheet1", `A${r}`).text)).toEqual(shown);
  });

  it("is one undo step and leaves formulas, text and empty cells as they were", () => {
    const s = new SheetSession(createWorkbook("t", ["Sheet1"]));
    s.setCells("Sheet1", { A1: 4, A2: "=A1*2", A3: "abc", B1: 1.5 });
    s.setFormat("Sheet1", "A1:C3", "@");
    expect([s.value("Sheet1", "A1"), s.value("Sheet1", "B1")]).toEqual(["4", "1.5"]);
    expect(s.cell("Sheet1", "A2")?.f).toBe("A1*2");
    expect(s.value("Sheet1", "A3")).toBe("abc");
    expect(s.cell("Sheet1", "C3")?.v ?? null).toBe(null);
    s.undo();
    expect([s.value("Sheet1", "A1"), s.value("Sheet1", "B1")]).toEqual([4, 1.5]);
  });
});

describe("changing Plain text cells to something that can be calculated", () => {
  const book = () => {
    const s = new SheetSession(createWorkbook("t", ["Sheet1"]));
    s.setCells("Sheet1", { A1: 489, A2: 329.99, A3: 259.5, A4: "word" });
    s.setFormat("Sheet1", "A1:A4", "@");
    return s;
  };

  it("makes the text numbers into numbers again, so they add up", () => {
    const s = book();
    s.setCell("Sheet1", "B1", "=SUM(A1:A4)");
    expect(s.value("Sheet1", "B1")).toBe(0);
    s.setFormat("Sheet1", "A1:A4", "#,##0.00");
    expect([1, 2, 3].map((r) => s.value("Sheet1", `A${r}`))).toEqual([489, 329.99, 259.5]);
    expect(s.value("Sheet1", "B1")).toBeCloseTo(1078.49);
    expect([1, 2, 3].map((r) => s.display("Sheet1", `A${r}`).text)).toEqual(["489.00", "329.99", "259.50"]);
    expect(s.value("Sheet1", "A4")).toBe("word");
  });

  it("does the same when they go back to General, bringing the look they were written in", () => {
    const s = new SheetSession(createWorkbook("t", ["Sheet1"]));
    s.setFormat("Sheet1", "A1:A5", "@");
    s.setCells("Sheet1", { A1: "12", A2: "$5", A3: "50%", A4: "2026-03-05", A5: "00123x" });
    expect(s.value("Sheet1", "A2")).toBe("$5");
    s.setFormat("Sheet1", "A1:A5", null);
    expect([1, 2, 3, 4].map((r) => typeof s.value("Sheet1", `A${r}`))).toEqual(["number", "number", "number", "number"]);
    expect(s.display("Sheet1", "A2").text).toBe("$5.00");
    expect(s.display("Sheet1", "A3").text).toBe("50%");
    expect(s.display("Sheet1", "A4").text).toBe("2026-03-05");
    expect(s.value("Sheet1", "A5")).toBe("00123x");
  });

  it("converts text numbers when a number format is chosen for them, even from General", () => {
    const s = new SheetSession(createWorkbook("t", ["Sheet1"]));
    s.setCells("Sheet1", { A1: "10", A2: "20" });
    s.setFormat("Sheet1", "A1:A2", "@");
    s.setFormat("Sheet1", "A1:A2", null);
    s.setFormat("Sheet1", "A1:A2", "@");
    expect(s.value("Sheet1", "A1")).toBe("10");
    s.setFormat("Sheet1", "A1:A2", "0.0");
    expect([s.value("Sheet1", "A1"), s.value("Sheet1", "A2")]).toEqual([10, 20]);
  });

  it("leaves text in General cells alone when nothing but General is chosen, and formulas as they are", () => {
    const s = new SheetSession(createWorkbook("t", ["Sheet1"]));
    s.setCells("Sheet1", { A1: "'007", A2: "=1+1" });
    s.setFormat("Sheet1", "A1:A2", null);
    expect(s.value("Sheet1", "A1")).toBe("007");
    expect(s.cell("Sheet1", "A2")?.f).toBe("1+1");
  });

  it("is one undo step", () => {
    const s = book();
    s.setFormat("Sheet1", "A1:A3", null);
    expect(s.value("Sheet1", "A1")).toBe(489);
    s.undo();
    expect(s.value("Sheet1", "A1")).toBe("489");
  });
});
