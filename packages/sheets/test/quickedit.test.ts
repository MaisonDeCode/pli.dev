import { describe, expect, it } from "vitest";
import { QUICK_SYMBOLS, autoSumFormula, entryKeyboard, insertTyped, caretAfter, numericEntry, startFormula } from "../src";

describe("typing at the caret", () => {
  it("puts the text in at the caret and leaves the caret after it", () => {
    expect(insertTyped("=A1", 3, 3, "+")).toEqual({ text: "=A1+", caret: 4 });
    expect(insertTyped("=A1B", 3, 3, "+")).toEqual({ text: "=A1+B", caret: 4 });
  });
  it("replaces the selection, in either direction", () => {
    expect(insertTyped("=SUM(A1)", 5, 7, "B2")).toEqual({ text: "=SUM(B2)", caret: 7 });
    expect(insertTyped("=SUM(A1)", 7, 5, "B2")).toEqual({ text: "=SUM(B2)", caret: 7 });
  });
  it("can leave the caret inside what was typed", () => {
    expect(insertTyped("=", 1, 1, "SUM()", 1)).toEqual({ text: "=SUM()", caret: 5 });
    expect(insertTyped("", 0, 0, "x", 9)).toEqual({ text: "x", caret: 0 });
  });
  it("keeps a caret that points outside the text inside it", () => {
    expect(insertTyped("ab", 9, 12, "!")).toEqual({ text: "ab!", caret: 3 });
    expect(insertTyped("ab", -3, -1, "!")).toEqual({ text: "!ab", caret: 1 });
  });
  it("has every symbol once", () => {
    expect(new Set(QUICK_SYMBOLS).size).toBe(QUICK_SYMBOLS.length);
    for (const s of ["=", "+", "-", "*", "/", "^", "(", ")", ",", ":", ";", "$", '"', "!", "%", "<", ">", "&"]) expect(QUICK_SYMBOLS).toContain(s);
  });
});

describe("moving the caret", () => {
  it("steps by one and stops at the ends", () => {
    expect(caretAfter("abc", 1, 1, 1)).toBe(2);
    expect(caretAfter("abc", 1, 1, -1)).toBe(0);
    expect(caretAfter("abc", 0, 0, -1)).toBe(0);
    expect(caretAfter("abc", 3, 3, 1)).toBe(3);
    expect(caretAfter("", 0, 0, 1)).toBe(0);
  });
  it("collapses a selection to its edge", () => {
    expect(caretAfter("abcdef", 1, 4, -1)).toBe(1);
    expect(caretAfter("abcdef", 1, 4, 1)).toBe(4);
    expect(caretAfter("abcdef", 4, 1, 1)).toBe(4);
  });
  it("steps over an emoji whole", () => {
    const t = "a😀b";
    expect(caretAfter(t, 1, 1, 1)).toBe(3);
    expect(caretAfter(t, 3, 3, -1)).toBe(1);
  });
});

describe("the function button", () => {
  it("adds an = to text that isn't a formula yet", () => {
    expect(startFormula("", 0, 0)).toEqual({ text: "=", caret: 1, added: true });
    expect(startFormula("5", 1, 1)).toEqual({ text: "=5", caret: 2, added: true });
  });
  it("leaves a formula alone", () => {
    expect(startFormula("=A1+", 4, 4)).toEqual({ text: "=A1+", caret: 4, added: false });
  });
});

describe("AutoSum", () => {
  const grid = (cells: string[]) => {
    const set = new Set(cells);
    return (r: number, c: number) => set.has(`${r},${c}`);
  };
  it("sums the numbers above", () => {
    expect(autoSumFormula(grid(["1,2", "2,2", "3,2"]), 4, 2)).toEqual({ text: "=SUM(B1:B3)", caret: 11 });
  });
  it("stops at the first gap above", () => {
    expect(autoSumFormula(grid(["1,2", "3,2", "4,2"]), 5, 2).text).toBe("=SUM(B3:B4)");
  });
  it("writes a single number as one cell", () => {
    expect(autoSumFormula(grid(["2,1"]), 3, 1).text).toBe("=SUM(A2)");
  });
  it("looks to the left when there is nothing above", () => {
    expect(autoSumFormula(grid(["2,1", "2,2"]), 2, 3).text).toBe("=SUM(A2:B2)");
  });
  it("prefers above to the left", () => {
    expect(autoSumFormula(grid(["1,2", "2,1"]), 2, 2).text).toBe("=SUM(B1)");
  });
  it("gives an empty sum with the caret inside when there is nothing to add", () => {
    expect(autoSumFormula(grid([]), 5, 5)).toEqual({ text: "=SUM()", caret: 5 });
    expect(autoSumFormula(grid([]), 1, 1)).toEqual({ text: "=SUM()", caret: 5 });
  });
});

describe("which keyboard to ask for", () => {
  it("asks for numbers on a number cell while a plain number is typed", () => {
    expect(entryKeyboard("", true)).toBe("decimal");
    expect(entryKeyboard("12.5", true)).toBe("decimal");
    expect(entryKeyboard("-3,", true)).toBe("decimal");
  });
  it("keeps the full keyboard for formulas, text and other cells", () => {
    expect(entryKeyboard("=1", true)).toBe("text");
    expect(entryKeyboard("12 apples", true)).toBe("text");
    expect(entryKeyboard("1e5", true)).toBe("text");
    expect(entryKeyboard("12", false)).toBe("text");
    expect(entryKeyboard("", false)).toBe("text");
  });
});

describe("which cells are for numbers", () => {
  it("takes a number, plain or in a number format", () => {
    expect(numericEntry({ v: 3 })).toBe(true);
    expect(numericEntry({ v: 3, fmt: "General" })).toBe(true);
    expect(numericEntry({ v: 3, fmt: "#,##0.00" })).toBe(true);
    expect(numericEntry({ v: 3, fmt: '"$"#,##0.00' })).toBe(true);
    expect(numericEntry({ v: 3, fmt: "0.0%" })).toBe(true);
    expect(numericEntry({ v: 3, fmt: "0.00E+00" })).toBe(true);
    expect(numericEntry({ v: 3, fmt: '#,##0 "days"' })).toBe(true);
    expect(numericEntry({ v: 3, fmt: "[Red]0.0;[Blue]-0.0" })).toBe(true);
  });
  it("leaves dates, times, text, formulas and empty cells to the full keyboard", () => {
    expect(numericEntry({ v: 45000, fmt: "yyyy-mm-dd" })).toBe(false);
    expect(numericEntry({ v: 0.5, fmt: "h:mm AM/PM" })).toBe(false);
    expect(numericEntry({ v: 0.5, fmt: "[h]:mm" })).toBe(false);
    expect(numericEntry({ v: 3, fmt: "@" })).toBe(false);
    expect(numericEntry({ v: "x" })).toBe(false);
    expect(numericEntry({ v: 3, f: "A1+1" })).toBe(false);
    expect(numericEntry(undefined)).toBe(false);
    expect(numericEntry({})).toBe(false);
  });
});
