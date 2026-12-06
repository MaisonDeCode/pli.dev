// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SheetSession, createWorkbook } from "@pli.dev/sheets";
import { PliSheet } from "../src";
import { presetFor, sameFormat } from "../src/numberformat";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 400 });
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute("open"); };
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

// 45000 is 15 March 2023.
const DAY = 45000;
const cellXY = (row: number, col: number) => ({ clientX: 48 + (col - 1) * 64 + 10, clientY: 24 + (row - 1) * 20 + 10 });
const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
const pointer = (type: string, xy: { clientX: number; clientY: number }) => act(() => void q(".pli-grid-scroller").dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...xy })));
const click = (row: number, col: number) => (pointer("pointerdown", cellXY(row, col)), pointer("pointerup", cellXY(row, col)));
const drag = (from: [number, number], to: [number, number]) => (pointer("pointerdown", cellXY(...from)), pointer("pointermove", cellXY(...to)), pointer("pointerup", cellXY(...to)));
const press = (e: Element) => act(() => void e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const dialog = () => document.querySelector<HTMLDialogElement>("dialog[open]");
const codeBox = () => dialog()!.querySelector<HTMLInputElement>('input[type="text"]')!;
const setCode = (v: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(codeBox(), v);
    codeBox().dispatchEvent(new Event("input", { bubbles: true }));
  });
const preview = () => dialog()!.querySelector(".pli-fmt-preview strong")!.textContent;
const apply = () => act(() => void dialog()!.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
const option = (label: string) => [...dialog()!.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent!.startsWith(label))!;
const sink = () => q<HTMLTextAreaElement>(".pli-grid-sink");
const typeIn = (text: string) => {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(sink(), text);
    sink().dispatchEvent(new Event("input", { bubbles: true }));
  });
  act(() => void sink().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
};
const formatButton = () => q<HTMLButtonElement>('button[aria-label="Number format"]');
const texts = () => [...host.querySelectorAll(".pli-cell")].map((e) => e.textContent);

function mount(setup: (s: SheetSession) => void) {
  const session = new SheetSession(createWorkbook("t", ["Sheet1"]), { now: () => DAY });
  setup(session);
  act(() => root.render(<PliSheet session={session} />));
  return session;
}

/** Opens the toolbar's number format list and chooses "More formats…". */
function openDialog() {
  press(formatButton());
  press([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((b) => b.textContent?.includes("More formats"))!);
  expect(dialog()).toBeTruthy();
}

describe("choosing a date format", () => {
  it("lists More formats in the toolbar, and opens it on the cell's own format", () => {
    mount((s) => {
      s.setValues("Sheet1", "A1", [[DAY]]);
      s.setFormat("Sheet1", "A1", "MM/DD/YY");
    });
    click(1, 1);
    openDialog();
    expect(codeBox().value).toBe("MM/DD/YY");
    expect(preview()).toBe("03/15/23");
    // It is the list's "month, day, short year" under another spelling, so that one is marked.
    expect(dialog()!.querySelector('[role="option"][aria-selected="true"]')!.textContent).toContain("Month, day, short year");
  });

  it("changes the cell to YYYY-MM-DD from the list or from a typed code, keeping the date", () => {
    const s = mount((x) => {
      x.setValues("Sheet1", "A1", [[DAY]]);
      x.setFormat("Sheet1", "A1", "MM/DD/YY");
    });
    click(1, 1);
    openDialog();
    press(option("Year, month, day"));
    expect(codeBox().value).toBe("yyyy-mm-dd");
    expect(preview()).toBe("2023-03-15");
    apply();
    expect(dialog()).toBeNull();
    expect(s.cell("Sheet1", "A1")).toMatchObject({ v: DAY, fmt: "yyyy-mm-dd" });
    expect(s.display("Sheet1", "A1").text).toBe("2023-03-15");

    openDialog();
    setCode("D MMM YYYY");
    expect(preview()).toBe("15 Mar 2023");
    apply();
    expect(s.cell("Sheet1", "A1")).toMatchObject({ v: DAY, fmt: "D MMM YYYY" });
    expect(s.display("Sheet1", "A1").text).toBe("15 Mar 2023");

    // The grid draws it too (a short code, as the cells here are narrow).
    openDialog();
    setCode("dd/mm/yy");
    apply();
    expect(texts()).toContain("15/03/23");
  });

  it("offers each of the usual date formats and shows what they make", () => {
    mount((s) => s.setValues("Sheet1", "A1", [[DAY + 0.75]]));
    click(1, 1);
    openDialog();
    const text = (label: string) => option(label).textContent;
    expect(text("Month, day, year")).toContain("03/15/2023");
    expect(text("Day, month, year")).toContain("15/03/2023");
    expect(text("Year, month, day")).toContain("2023-03-15");
    expect(text("Day, month name, year")).toContain("15 Mar 2023");
    expect(text("Month name, day, year")).toContain("March 15, 2023");
    expect(text("24-hour")).toContain("18:00");
    expect(text("Year first, 24-hour")).toContain("2023-03-15 18:00:00");
  });

  it("applies to every cell of a selected range, and undo and redo move it back and forth", () => {
    const s = mount((x) => x.setValues("Sheet1", "A1", [[DAY], [DAY + 1], [DAY + 2]]));
    drag([1, 1], [3, 1]);
    openDialog();
    setCode("DD/MM/YYYY");
    apply();
    expect(["A1", "A2", "A3"].map((a) => s.display("Sheet1", a).text)).toEqual(["15/03/2023", "16/03/2023", "17/03/2023"]);
    act(() => s.undo());
    expect(["A1", "A2", "A3"].map((a) => s.cell("Sheet1", a)?.fmt)).toEqual([undefined, undefined, undefined]);
    act(() => s.redo());
    expect(["A1", "A2", "A3"].map((a) => s.cell("Sheet1", a)?.fmt)).toEqual(["DD/MM/YYYY", "DD/MM/YYYY", "DD/MM/YYYY"]);
    expect(["A1", "A2", "A3"].map((a) => s.cell("Sheet1", a)?.v)).toEqual([DAY, DAY + 1, DAY + 2]);
  });

  it("shows the active cell's format in the toolbar, by name or as its code", () => {
    mount((s) => {
      s.setValues("Sheet1", "A1", [[DAY], [DAY], [DAY], [DAY]]);
      s.setFormat("Sheet1", "A1", "yyyy-mm-dd");
      s.setFormat("Sheet1", "A2", "YYYY-MM-DD");
      s.setFormat("Sheet1", "A3", "d mmm yyyy");
      s.setFormat("Sheet1", "A4", "dd.mm.yy");
    });
    const label = () => formatButton().textContent!.trim().replace(/\s+/g, " ");
    click(1, 1);
    expect(label()).toContain("Date (ISO)");
    click(2, 1);
    expect(label()).toContain("Date (ISO)");
    click(3, 1);
    expect(label()).toContain("Day, month name, year");
    click(4, 1);
    expect(label()).toContain("dd.mm.yy");
  });

  it("opens from the Format menu as well", () => {
    mount((s) => s.setValues("Sheet1", "A1", [[DAY]]));
    click(1, 1);
    const menu = [...host.querySelectorAll<HTMLButtonElement>(".pli-menubar-button")].find((b) => b.textContent === "Format")!;
    press(menu);
    const number = [...document.querySelectorAll<HTMLElement>(".pli-menu-item")].find((b) => b.textContent?.includes("Number"))!;
    press(number);
    press([...document.querySelectorAll<HTMLElement>(".pli-menu-item")].find((b) => b.textContent?.includes("More formats"))!);
    expect(dialog()).toBeTruthy();
  });
});

describe("a format code that Excel would refuse", () => {
  it("says why and does not change the cell", () => {
    const s = mount((x) => x.setValues("Sheet1", "A1", [[DAY]]));
    click(1, 1);
    openDialog();
    setCode("yyyy-mm-ddThh:mm");
    expect(dialog()!.querySelector('[role="alert"]')!.textContent).toMatch(/letter "T"/);
    apply();
    expect(dialog()).toBeTruthy();
    expect(s.cell("Sheet1", "A1")?.fmt).toBeUndefined();
    setCode("");
    expect(dialog()!.querySelector('[role="alert"]')!.textContent).toMatch(/Type a format code/);
    setCode('yyyy-mm-dd"T"hh:mm');
    expect(dialog()!.querySelector('[role="alert"]')).toBeNull();
    expect(preview()).toBe("2023-03-15T00:00");
    apply();
    expect(s.cell("Sheet1", "A1")?.fmt).toBe('yyyy-mm-dd"T"hh:mm');
  });

  it("takes General as putting the format back", () => {
    const s = mount((x) => {
      x.setValues("Sheet1", "A1", [[DAY]]);
      x.setFormat("Sheet1", "A1", "yyyy-mm-dd");
    });
    click(1, 1);
    openDialog();
    setCode("General");
    apply();
    expect(s.cell("Sheet1", "A1")?.fmt).toBeUndefined();
  });
});

describe("format codes compared", () => {
  it("ignores case for dates and times only", () => {
    expect(sameFormat("YYYY-MM-DD", "yyyy-mm-dd")).toBe(true);
    expect(sameFormat(null, "")).toBe(true);
    expect(sameFormat("0.00E+00", "0.00e+00")).toBe(false);
    expect(presetFor("D MMM YYYY")?.label).toBe("Day, month name, year");
    expect(presetFor("dd.mm.yy")).toBeUndefined();
  });
});

describe("typing a date into cells that have a format", () => {
  const DEC1 = 46357;

  it("reads each way of typing a date as a date shown in the cell's format, down a formatted range", () => {
    const s = mount((x) => x.setFormat("Sheet1", "A1:A4", "dd/mm/yy"));
    click(1, 1);
    for (const typed of ["12/1/2026", "2026-12-01", "Dec 1, 2026", "12/1/26"]) typeIn(typed);
    expect(["A1", "A2", "A3", "A4"].map((a) => s.cell("Sheet1", a))).toEqual(Array(4).fill({ v: DEC1, fmt: "dd/mm/yy" }));
    expect(texts().filter((t) => t === "01/12/26")).toHaveLength(4);
  });

  it("gives a cell with no format the format the date was typed in", () => {
    const s = mount(() => {});
    click(1, 1);
    typeIn("12/1/2026");
    expect(s.cell("Sheet1", "A1")).toEqual({ v: DEC1, fmt: "m/d/yyyy" });
  });

  it("keeps a typed date as text in a Text cell, and undo puts the cell back", () => {
    const s = mount((x) => {
      x.setFormat("Sheet1", "A1", "@");
      x.setFormat("Sheet1", "A2", "dd/mm/yy");
    });
    click(1, 1);
    typeIn("12/1/2026");
    expect(s.cell("Sheet1", "A1")).toEqual({ v: "12/1/2026", fmt: "@" });
    typeIn("12/1/2026");
    expect(s.display("Sheet1", "A2").text).toBe("01/12/26");
    act(() => s.undo());
    expect(s.cell("Sheet1", "A2")).toEqual({ fmt: "dd/mm/yy" });
    act(() => s.redo());
    expect(s.cell("Sheet1", "A2")).toEqual({ v: DEC1, fmt: "dd/mm/yy" });
  });

  it("keeps words that are not dates as words in a date cell", () => {
    const s = mount((x) => x.setFormat("Sheet1", "A1", "yyyy-mm-dd"));
    click(1, 1);
    typeIn("soon");
    expect(s.cell("Sheet1", "A1")).toEqual({ v: "soon", fmt: "yyyy-mm-dd" });
  });
});
