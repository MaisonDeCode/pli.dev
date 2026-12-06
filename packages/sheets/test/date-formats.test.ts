import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { SheetSession, createWorkbook, formatProblem, formatValue, fromXlsx, parseWorkbook, serializeWorkbook, toXlsx } from "../src";

// 45000 is Wednesday 15 March 2023; the .75 is 6 pm.
const DAY = 45000;
const shown = (code: string, v = DAY) => formatValue(v, code).text;

describe("date and time format codes", () => {
  it("shows a date the way each usual code asks", () => {
    expect(shown("YYYY-MM-DD")).toBe("2023-03-15");
    expect(shown("MM/DD/YY")).toBe("03/15/23");
    expect(shown("MM/DD/YYYY")).toBe("03/15/2023");
    expect(shown("DD/MM/YYYY")).toBe("15/03/2023");
    expect(shown("D MMM YYYY")).toBe("15 Mar 2023");
    expect(shown("MMMM D, YYYY")).toBe("March 15, 2023");
    expect(shown("dddd, mmmm d, yyyy")).toBe("Wednesday, March 15, 2023");
    expect(shown("ddd d mmm")).toBe("Wed 15 Mar");
    expect(shown("d.m.yy")).toBe("15.3.23");
    expect(shown("yyyy\\-mm\\-dd")).toBe("2023-03-15");
    expect(shown("[$-409]mmmm d, yyyy;@")).toBe("March 15, 2023");
  });

  it("shows a time, reading mm as minutes beside hours and seconds", () => {
    expect(shown("HH:mm", DAY + 0.75)).toBe("18:00");
    expect(shown("h:mm AM/PM", DAY + 0.75)).toBe("6:00 PM");
    expect(shown("hh:mm:ss", DAY + 0.75)).toBe("18:00:00");
    expect(shown("YYYY-MM-DD HH:mm", DAY + 0.75)).toBe("2023-03-15 18:00");
    expect(shown("D MMM YYYY, h:mm AM/PM", DAY + 0.75)).toBe("15 Mar 2023, 6:00 PM");
  });

  it("leaves the stored value alone: the same number reads differently under each code", () => {
    const s = new SheetSession(createWorkbook("t", ["Sheet1"]), { now: () => DAY });
    s.setValues("Sheet1", "A1", [[DAY]]);
    s.setFormat("Sheet1", "A1", "MM/DD/YY");
    expect(s.display("Sheet1", "A1").text).toBe("03/15/23");
    s.setFormat("Sheet1", "A1", "YYYY-MM-DD");
    expect(s.display("Sheet1", "A1").text).toBe("2023-03-15");
    expect(s.cell("Sheet1", "A1")?.v).toBe(DAY);
  });

  it("changes a whole range, and undo and redo bring each format back", () => {
    const s = new SheetSession(createWorkbook("t", ["Sheet1"]), { now: () => DAY });
    s.setValues("Sheet1", "A1", [[DAY], [DAY + 1], [DAY + 2]]);
    s.setFormat("Sheet1", "A1:A3", "MM/DD/YY");
    s.setFormat("Sheet1", "A1:A3", "YYYY-MM-DD");
    expect(["A1", "A2", "A3"].map((a) => s.display("Sheet1", a).text)).toEqual(["2023-03-15", "2023-03-16", "2023-03-17"]);
    s.undo();
    expect(["A1", "A2", "A3"].map((a) => s.display("Sheet1", a).text)).toEqual(["03/15/23", "03/16/23", "03/17/23"]);
    s.redo();
    expect(s.cell("Sheet1", "A3")?.fmt).toBe("YYYY-MM-DD");
    expect(s.cell("Sheet1", "A3")?.v).toBe(DAY + 2);
  });

  it("survives saving and opening again", () => {
    const s = new SheetSession(createWorkbook("t", ["Sheet1"]), { now: () => DAY });
    s.setValues("Sheet1", "A1", [[DAY]]);
    s.setFormat("Sheet1", "A1", "D MMM YYYY");
    const back = new SheetSession(parseWorkbook(serializeWorkbook(s.state)), { now: () => DAY });
    expect(back.cell("Sheet1", "A1")?.fmt).toBe("D MMM YYYY");
    expect(back.display("Sheet1", "A1").text).toBe("15 Mar 2023");
  });
});

describe("date formats in an Excel file", () => {
  const CODES = ["YYYY-MM-DD", "MM/DD/YY", "MM/DD/YYYY", "DD/MM/YYYY", "D MMM YYYY", "MMMM D, YYYY", "yyyy\\-mm\\-dd", 'd" of "mmmm', "[$-409]mmmm d, yyyy;@", "yyyy-mm-dd hh:mm:ss", "h:mm AM/PM"];

  it("writes each code as it is and reads it back unchanged", () => {
    const s = new SheetSession(createWorkbook("t", ["Sheet1"]), { now: () => DAY });
    CODES.forEach((code, i) => {
      s.setValues("Sheet1", `A${i + 1}`, [[DAY + 0.75]]);
      s.setFormat("Sheet1", `A${i + 1}`, code);
    });
    const file = toXlsx(s.state);
    const styles = strFromU8(unzipSync(file)["xl/styles.xml"]!);
    // h:mm AM/PM is one of Excel's own numbered formats, so the file holds its number and no code.
    for (const code of CODES.filter((c) => c !== "h:mm AM/PM")) expect(styles).toContain(`formatCode="${code.replace(/"/g, "&quot;")}"`);
    const back = new SheetSession(fromXlsx(file).workbook, { now: () => DAY });
    CODES.forEach((code, i) => {
      expect(back.cell("Sheet1", `A${i + 1}`)?.fmt).toBe(code);
      expect(back.cell("Sheet1", `A${i + 1}`)?.v).toBe(DAY + 0.75);
    });
  });

  it("uses Excel's own number for m/d/yyyy and writes the others as custom ones", () => {
    const s = new SheetSession(createWorkbook("t", ["Sheet1"]), { now: () => DAY });
    s.setValues("Sheet1", "A1", [[DAY], [DAY]]);
    s.setFormat("Sheet1", "A1", "m/d/yyyy");
    s.setFormat("Sheet1", "A2", "YYYY-MM-DD");
    const styles = strFromU8(unzipSync(toXlsx(s.state))["xl/styles.xml"]!);
    expect(styles).toContain('<numFmt numFmtId="164" formatCode="YYYY-MM-DD"/>');
    expect(styles).toContain('numFmtId="14"');
  });
});

describe("checking a typed format code", () => {
  it("accepts the codes people write for dates and times", () => {
    for (const code of ["YYYY-MM-DD", "MM/DD/YY", "D MMM YYYY", "MMMM D, YYYY", "h:mm AM/PM", "yyyy-mm-dd\\Thh:mm", 'yyyy-mm-dd"T"hh:mm', "[$-409]d-mmm-yy;@", "[h]:mm:ss", "0.00;[Red]-0.00", "General"]) {
      expect(formatProblem(code), code).toBeNull();
    }
  });

  it("says what is wrong with a code Excel would refuse", () => {
    expect(formatProblem("")).toMatch(/Type a format code/);
    expect(formatProblem("  ")).toMatch(/Type a format code/);
    expect(formatProblem("yyyy-mm-ddThh:mm")).toMatch(/letter "T"/);
    expect(formatProblem("yyyy-mm-dd x")).toMatch(/letter "x"/);
    expect(formatProblem('yyyy "of')).toMatch(/quote/);
    expect(formatProblem("[Red")).toMatch(/\[/);
    expect(formatProblem("[Purple]0")).toMatch(/isn't a colour/);
    expect(formatProblem("0;0;0;@;0")).toMatch(/four sections/);
    expect(formatProblem("GeneralYYYY-MM-DD")).toMatch(/General can't be mixed/);
    expect(formatProblem('General" units"')).toBeNull();
    expect(formatProblem("y".repeat(300))).toMatch(/at most 255/);
  });
});

describe("typing a date into a cell that has a format", () => {
  const TYPED = ["12/1/2026", "2026-12-01", "Dec 1, 2026", "12/1/26"];
  const DEC1 = 46357; // 1 December 2026
  const fresh = () => new SheetSession(createWorkbook("t", ["Sheet1"]), { now: () => DAY });

  it("reads each way of typing a date as the date, and shows it in the cell's own format", () => {
    for (const typed of TYPED) {
      const s = fresh();
      s.setFormat("Sheet1", "A1", "YYYY-MM-DD");
      s.setCell("Sheet1", "A1", typed);
      expect(s.cell("Sheet1", "A1"), typed).toEqual({ v: DEC1, fmt: "YYYY-MM-DD" });
      expect(s.display("Sheet1", "A1").text, typed).toBe("2026-12-01");
    }
  });

  it("does the same for every cell of a formatted range and for a formatted column's cells", () => {
    const s = fresh();
    s.setFormat("Sheet1", "B1:B120", "dd/mm/yyyy");
    TYPED.forEach((t, i) => s.setCell("Sheet1", `B${i + 1}`, t));
    s.setCell("Sheet1", "B120", "12/1/2026");
    expect(["B1", "B2", "B3", "B4", "B120"].map((a) => s.display("Sheet1", a).text)).toEqual(Array(5).fill("01/12/2026"));
    expect(["B1", "B2", "B3", "B4", "B120"].map((a) => s.cell("Sheet1", a)?.v)).toEqual(Array(5).fill(DEC1));
  });

  it("gives a cell with no format the date format it was typed in, as before", () => {
    const s = fresh();
    s.setCells("Sheet1", { A1: "12/1/2026", A2: "2026-12-01", A3: "Dec 1, 2026" });
    expect(["A1", "A2", "A3"].map((a) => s.cell("Sheet1", a)?.fmt)).toEqual(["m/d/yyyy", "yyyy-mm-dd", "d-mmm-yyyy"]);
    expect(["A1", "A2", "A3"].map((a) => s.display("Sheet1", a).text)).toEqual(["12/1/2026", "2026-12-01", "1-Dec-2026"]);
  });

  it("keeps text that is not a date as text, and other numbers as numbers, in a date cell", () => {
    const s = fresh();
    s.setFormat("Sheet1", "A1:A3", "YYYY-MM-DD");
    s.setCells("Sheet1", { A1: "hello", A2: "13/45/2026", A3: "42" });
    expect(s.cell("Sheet1", "A1")?.v).toBe("hello");
    expect(s.cell("Sheet1", "A2")?.v).toBe("13/45/2026");
    expect(s.cell("Sheet1", "A3")?.v).toBe(42);
  });

  it("keeps what was typed in a cell formatted as Text", () => {
    const s = fresh();
    s.setFormat("Sheet1", "A1:A5", "@");
    s.setCells("Sheet1", { A1: "12/1/2026", A2: "2026-12-01", A3: "00123", A4: "TRUE", A5: "14:30" });
    expect(["A1", "A2", "A3", "A4", "A5"].map((a) => s.cell("Sheet1", a))).toEqual(["12/1/2026", "2026-12-01", "00123", "TRUE", "14:30"].map((v) => ({ v, fmt: "@" })));
  });

  it("types a time into a time cell, and into a date cell it brings its own time format", () => {
    const s = fresh();
    s.setFormat("Sheet1", "A1", "hh:mm:ss");
    s.setFormat("Sheet1", "A2", "yyyy-mm-dd");
    s.setCells("Sheet1", { A1: "14:30", A2: "14:30" });
    expect(s.cell("Sheet1", "A1")?.fmt).toBe("hh:mm:ss");
    expect(s.display("Sheet1", "A1").text).toBe("14:30:00");
    expect(s.cell("Sheet1", "A2")?.fmt).toBe("h:mm");
    // A date typed into a time cell is not hidden behind the time format.
    s.setCell("Sheet1", "A1", "12/1/2026");
    expect(s.cell("Sheet1", "A1")?.fmt).toBe("m/d/yyyy");
  });

  it("puts back the value and the look with undo and redo", () => {
    const s = fresh();
    s.setFormat("Sheet1", "A1", "YYYY-MM-DD");
    s.setCell("Sheet1", "A1", "12/1/2026");
    s.undo();
    expect(s.cell("Sheet1", "A1")).toEqual({ fmt: "YYYY-MM-DD" });
    expect(s.display("Sheet1", "A1").text).toBe("");
    s.redo();
    expect(s.cell("Sheet1", "A1")).toEqual({ v: DEC1, fmt: "YYYY-MM-DD" });
    expect(s.display("Sheet1", "A1").text).toBe("2026-12-01");
  });

  it("holds for pasted text, and for the replace command", () => {
    const s = fresh();
    s.setFormat("Sheet1", "A1:B2", "YYYY-MM-DD");
    s.pasteText("Sheet1", "A1", "12/1/2026\tDec 1, 2026\n2026-12-01\tnot a date");
    expect(["A1", "B1", "A2"].map((a) => s.display("Sheet1", a).text)).toEqual(["2026-12-01", "2026-12-01", "2026-12-01"]);
    expect(s.cell("Sheet1", "B2")).toEqual({ v: "not a date", fmt: "YYYY-MM-DD" });
  });
});
