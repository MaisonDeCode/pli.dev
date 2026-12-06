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
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 400 });
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

// Row headers are 48 wide and column headers 24 tall; columns 64 wide and rows 20 tall.
const cellXY = (row: number, col: number) => ({ clientX: 48 + (col - 1) * 64 + 10, clientY: 24 + (row - 1) * 20 + 10 });
const colHeaderXY = (col: number) => ({ clientX: 48 + (col - 1) * 64 + 10, clientY: 12 });
const rowHeaderXY = (row: number) => ({ clientX: 24, clientY: 24 + (row - 1) * 20 + 10 });
const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
const pointer = (type: string, xy: { clientX: number; clientY: number }, extra: MouseEventInit = {}) =>
  act(() => void q(".pli-grid-scroller").dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...xy, ...extra })));
const press = (xy: { clientX: number; clientY: number }, extra: MouseEventInit = {}) => (pointer("pointerdown", xy, extra), pointer("pointerup", xy, extra));
const ctrl = { ctrlKey: true };
const sink = () => q<HTMLTextAreaElement>(".pli-grid-sink");
const key = (k: string, init: KeyboardEventInit = {}) => act(() => void sink().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init })));

const menu = (name: string) => [...host.querySelectorAll<HTMLElement>(".pli-menubar button")].find((b) => b.textContent === name)!;
const item = (text: string) => [...document.querySelectorAll<HTMLElement>("[role^=menuitem]")].find((e) => e.textContent?.includes(text));
const click = (e: Element) => act(() => void e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const choose = (top: string, text: string) => {
  click(menu(top));
  const it = item(text);
  expect(it, text).toBeTruthy();
  click(it!);
};

function mount(cells: Record<string, string | number> = {}) {
  const session = new SheetSession(createWorkbook("t", ["Sheet1"]));
  session.setCells("Sheet1", cells);
  act(() => root.render(<PliSheet session={session} />));
  return session;
}
const sheetOf = (s: SheetSession) => s.sheet("Sheet1");

describe("Ctrl+selecting several rows, columns or cells", () => {
  it("hides every selected row, not only the last one picked", () => {
    const s = mount({ A1: 1, A2: 2, A3: 3, A4: 4, A5: 5 });
    press(rowHeaderXY(1));
    press(rowHeaderXY(3), ctrl);
    press(rowHeaderXY(5), ctrl);
    choose("Edit", "Hide 3 rows");
    const rows = sheetOf(s).rows ?? {};
    expect([1, 2, 3, 4, 5].map((r) => !!rows[String(r)]?.hidden)).toEqual([true, false, true, false, true]);
    s.undo();
    expect(Object.values(sheetOf(s).rows ?? {}).some((r) => r.hidden)).toBe(false);
  });

  it("deletes every selected row in one undo step, with the numbers before each one still right", () => {
    const s = mount({ A1: 1, A2: 2, A3: 3, A4: 4, A5: 5 });
    press(rowHeaderXY(1));
    press(rowHeaderXY(3), ctrl);
    press(rowHeaderXY(4), ctrl);
    choose("Edit", "Delete 3 rows");
    expect([s.value("Sheet1", "A1"), s.value("Sheet1", "A2"), s.value("Sheet1", "A3")]).toEqual([2, 5, null]);
    s.undo();
    expect([s.value("Sheet1", "A1"), s.value("Sheet1", "A3"), s.value("Sheet1", "A4"), s.value("Sheet1", "A5")]).toEqual([1, 3, 4, 5]);
  });

  it("inserts a row above each selected row", () => {
    const s = mount({ A1: 1, A2: 2, A3: 3 });
    press(rowHeaderXY(1));
    press(rowHeaderXY(3), ctrl);
    choose("Insert", "Row above");
    expect([1, 2, 3, 4, 5].map((r) => s.value("Sheet1", `A${r}`))).toEqual([null, 1, 2, null, 3]);
  });

  it("deletes every selected column", () => {
    const s = mount({ A1: "a", B1: "b", C1: "c", D1: "d", E1: "e" });
    press(colHeaderXY(1));
    press(colHeaderXY(4), ctrl);
    choose("Edit", "Delete 2 columns");
    expect(["A1", "B1", "C1", "D1"].map((a) => s.value("Sheet1", a))).toEqual(["b", "c", "e", null]);
  });

  it("clears the contents of every selected cell with Delete", () => {
    const s = mount({ A1: 1, C3: 3, E5: 5 });
    press(cellXY(1, 1));
    press(cellXY(3, 3), ctrl);
    press(cellXY(5, 5), ctrl);
    key("Delete");
    expect([s.value("Sheet1", "A1"), s.value("Sheet1", "C3"), s.value("Sheet1", "E5")]).toEqual([null, null, null]);
  });

  it("applies bold to every selected range", () => {
    const s = mount({ A1: 1, C3: 3, E5: 5 });
    press(cellXY(1, 1));
    press(cellXY(3, 3), ctrl);
    press(cellXY(5, 5), ctrl);
    key("b", { ctrlKey: true });
    expect(["A1", "C3", "E5"].map((a) => !!s.cell("Sheet1", a)?.s?.bold)).toEqual([true, true, true]);
  });

  it("sizes every selected column when the edge of one of them is dragged", () => {
    const s = mount({ A1: "a", D1: "d" });
    press(colHeaderXY(1));
    press(colHeaderXY(4), ctrl);
    const edge = { clientX: 48 + 4 * 64 - 1, clientY: 12 };
    pointer("pointerdown", edge);
    pointer("pointermove", { clientX: edge.clientX + 60, clientY: 12 });
    pointer("pointerup", { clientX: edge.clientX + 60, clientY: 12 });
    const cols = sheetOf(s).columns ?? {};
    expect(cols["A"]?.size).toBeGreaterThan(0);
    expect(cols["A"]?.size).toBe(cols["D"]?.size);
    expect(cols["B"]?.size).toBeUndefined();
  });

  it("fits every selected column to its contents when the edge of one is double-clicked", () => {
    const s = mount({ A1: "a much longer piece of text than fits", C1: "x", D1: "another quite long piece of text here" });
    press(colHeaderXY(1));
    press(colHeaderXY(4), ctrl);
    const edge = { clientX: 48 + 4 * 64 - 1, clientY: 12 };
    pointer("dblclick", edge);
    const cols = sheetOf(s).columns ?? {};
    expect(cols["A"]?.size).toBeGreaterThan(10);
    expect(cols["D"]?.size).toBeGreaterThan(10);
    expect(cols["C"]?.size).toBeUndefined();
  });
});
