// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SheetSession, createWorkbook } from "@pli.dev/sheets";
import { PliSheet } from "../src";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 500 });
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
const sink = () => q<HTMLTextAreaElement>(".pli-grid-sink");
const press = (k: string, init: KeyboardEventInit = {}) => act(() => void sink().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init })));
const where = () => q<HTMLInputElement>("[aria-label='Name box']").value;
const goTo = (address: string) => {
  const box = q<HTMLInputElement>("[aria-label='Name box']");
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, address);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  act(() => void box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
};
const paste = (text: string, html = "") =>
  act(() => {
    const e = new Event("paste", { bubbles: true, cancelable: true }) as Event & { clipboardData: unknown };
    e.clipboardData = { getData: (t: string) => (t === "text/html" ? html : t === "text/plain" ? text : ""), files: [] };
    sink().dispatchEvent(e);
  });
const copyOut = (cut = false) => {
  const clip: Record<string, string> = {};
  const e = new Event(cut ? "cut" : "copy", { bubbles: true, cancelable: true }) as Event & { clipboardData: unknown };
  e.clipboardData = { setData: (t: string, v: string) => (clip[t] = v) };
  act(() => void sink().dispatchEvent(e));
  return clip;
};
const stats = () => host.querySelector(".pli-sheet-stats[aria-live]")?.textContent ?? "";

/** A 4 by 4 block of numbers with row 2 and column B hidden. */
function mount(rows: number[] = [2], cols: number[] = [2]) {
  const session = new SheetSession(createWorkbook("t", ["Sheet1"]));
  const id = session.sheet("Sheet1").id;
  session.setValues("Sheet1", "A1", [[1, 2, 3, 4], [10, 20, 30, 40], [100, 200, 300, 400], [1000, 2000, 3000, 4000]]);
  session.transact([
    ...rows.map((r) => ({ type: "set_size" as const, sheet: id, axis: "row" as const, index: r, hidden: true })),
    ...cols.map((c) => ({ type: "set_size" as const, sheet: id, axis: "col" as const, index: c, hidden: true })),
  ]);
  act(() => root.render(<PliSheet session={session} />));
  return session;
}

describe("the status bar with hidden rows and columns", () => {
  it("adds up only what shows", () => {
    mount();
    goTo("A1:D4");
    // rows 1, 3, 4 and columns A, C, D: 1+3+4 + 100+300+400 + 1000+3000+4000
    expect(stats()).toContain("Sum: 8,808");
    expect(stats()).toContain("Count: 9");
    expect(stats()).toContain("Average: 978.666667");
  });

  it("follows the rows a filter hides", () => {
    const s = mount([], []);
    s.setFilter("Sheet1", "A1:D4");
    s.filterColumn("Sheet1", 1, ["1", "100"]);
    goTo("A2:A4");
    expect(stats()).toContain("Sum: 100");
    expect(stats()).toContain("Count: 1");
  });
});

describe("formatting and clearing with hidden rows and columns", () => {
  it("bold changes only the cells that show", () => {
    const s = mount();
    goTo("A1:D4");
    press("b", { ctrlKey: true });
    expect(s.cell("Sheet1", "A1")?.s?.bold).toBe(true);
    expect(s.cell("Sheet1", "D4")?.s?.bold).toBe(true);
    expect(s.cell("Sheet1", "B1")?.s).toBeUndefined();
    expect(s.cell("Sheet1", "A2")?.s).toBeUndefined();
    expect(s.cell("Sheet1", "B2")?.s).toBeUndefined();
    press("b", { ctrlKey: true });
    expect(s.cell("Sheet1", "A1")?.s?.bold).toBeUndefined();
  });

  it("does nothing when only hidden cells are selected", () => {
    const s = mount();
    goTo("A2:D2");
    press("b", { ctrlKey: true });
    expect(s.cell("Sheet1", "B2")?.s).toBeUndefined();
    expect(Object.values(s.sheet("Sheet1").cells).some((c) => c.s)).toBe(false);
  });

  it("Delete empties only the cells that show", () => {
    const s = mount();
    goTo("A1:D4");
    press("Delete");
    expect(s.cell("Sheet1", "A1")).toBeUndefined();
    expect(s.value("Sheet1", "B1")).toBe(2);
    expect(s.value("Sheet1", "A2")).toBe(10);
    expect(s.value("Sheet1", "B2")).toBe(20);
    expect(s.cell("Sheet1", "D4")).toBeUndefined();
  });
});

describe("pasting with hidden rows and columns", () => {
  it("text goes to the next columns and rows that show, and the selection covers them", () => {
    const s = mount();
    goTo("F1");
    // column G is hidden
    s.transact([{ type: "set_size", sheet: s.sheet("Sheet1").id, axis: "col", index: 7, hidden: true }]);
    paste("a\tb\tc\nd\te\tf");
    expect([s.value("Sheet1", "F1"), s.value("Sheet1", "G1"), s.value("Sheet1", "H1"), s.value("Sheet1", "I1")]).toEqual(["a", null, "b", "c"]);
    expect([s.value("Sheet1", "F3"), s.value("Sheet1", "H3"), s.value("Sheet1", "I3")]).toEqual(["d", "e", "f"]);
    expect(s.value("Sheet1", "F2")).toBeNull(); // row 2 is hidden: the second row went to row 3
    expect(where()).toBe("F1:I3");
  });

  it("a copy takes only what shows, and pasting it back keeps to what shows", () => {
    const s = mount();
    goTo("A1:D4");
    const clip = copyOut();
    expect(clip["text/plain"]).toBe("1\t3\t4\n100\t300\t400\n1000\t3000\t4000");
    goTo("F1");
    paste(clip["text/plain"]!, clip["text/html"]);
    expect(s.value("Sheet1", "F1")).toBe(1);
    expect(s.value("Sheet1", "H3")).toBe(400);
    expect(s.value("Sheet1", "G1")).toBe(3);
    expect(s.value("Sheet1", "F2")).toBeNull();
    expect(where()).toBe("F1:H4");
    s.undo();
    expect(s.cell("Sheet1", "F1")).toBeUndefined();
  });

  it("a paste into hidden columns skips them", () => {
    const s = mount([], [6, 7]);
    goTo("A1:B2");
    const clip = copyOut();
    goTo("E1");
    paste(clip["text/plain"]!, clip["text/html"]);
    expect([s.value("Sheet1", "E1"), s.value("Sheet1", "F1"), s.value("Sheet1", "G1"), s.value("Sheet1", "H1")]).toEqual([1, null, null, 2]);
    expect([s.value("Sheet1", "E2"), s.value("Sheet1", "H2")]).toEqual([10, 20]);
  });
});

describe("Hide and Unhide in the Edit menu", () => {
  const menu = (name: string) => [...host.querySelectorAll<HTMLElement>(".pli-menubar button")].find((b) => b.textContent === name)!;
  const item = (text: string) => [...document.querySelectorAll<HTMLElement>("[role=menuitem]")].find((e) => e.textContent?.includes(text));
  const click = (e: Element) => act(() => void e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
  const choose = (text: string) => {
    click(menu("Edit"));
    const it = item(text);
    expect(it, text).toBeTruthy();
    click(it!);
  };

  it("hides the selected rows and columns, and shows them again", () => {
    const s = mount([], []);
    const sheet = () => s.sheet("Sheet1");
    goTo("B2:C3");
    choose("Hide 2 rows");
    expect([!!sheet().rows?.["2"]?.hidden, !!sheet().rows?.["3"]?.hidden, !!sheet().rows?.["1"]?.hidden]).toEqual([true, true, false]);
    goTo("A1:D4");
    choose("Unhide rows");
    expect(!!sheet().rows?.["2"]?.hidden || !!sheet().rows?.["3"]?.hidden).toBe(false);
    goTo("B1:C1");
    choose("Hide 2 columns");
    expect([!!sheet().columns?.["B"]?.hidden, !!sheet().columns?.["C"]?.hidden, !!sheet().columns?.["A"]?.hidden]).toEqual([true, true, false]);
    // Nothing is hidden among the rows now, so there is nothing to unhide there.
    goTo("A1:D4");
    click(menu("Edit"));
    expect(item("Unhide rows")).toBeUndefined();
    expect(item("Unhide columns")).toBeTruthy();
  });
});
