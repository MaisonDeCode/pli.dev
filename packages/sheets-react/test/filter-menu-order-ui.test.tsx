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

const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
const pointer = (type: string, xy: { clientX: number; clientY: number }, init: MouseEventInit = {}) => act(() => void q(".pli-grid-scroller").dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...xy, ...init })));
const click = (xy: { clientX: number; clientY: number }, init: MouseEventInit = {}) => (pointer("pointerdown", xy, init), pointer("pointerup", xy, init));
/** Cells are 64 by 20 pixels, after a header of 48 by 24. */
const cellAt = (row: number, col: number, dx = 10, dy = 10) => ({ clientX: 48 + (col - 1) * 64 + dx, clientY: 24 + (row - 1) * 20 + dy });

const rowsOf = (list: (string | number)[]) => [["Qty"], ...list.map((v) => [v])];

function mount(list: (string | number)[]) {
  const session = new SheetSession(createWorkbook("t", ["Sheet1"]));
  session.setValues("Sheet1", "A1", rowsOf(list));
  session.setFilter("Sheet1", `A1:A${list.length + 1}`);
  act(() => root.render(<PliSheet session={session} />));
  return session;
}
const openMenu = () => click(cellAt(1, 1, 64 - 8, 12));
const items = () => [...document.querySelectorAll<HTMLButtonElement>(".pli-grid-filtermenu .pli-menu-item")].map((b) => b.textContent);
const listed = () => [...document.querySelectorAll(".pli-grid-filtervalue")].map((e) => e.textContent);

describe("the filter menu", () => {
  it("lists numbers from smallest to largest by their value", () => {
    mount([1, 100, 111, 2, 23, 3000000, 4]);
    openMenu();
    expect(listed()).toEqual(["1", "2", "4", "23", "100", "111", "3000000"]);
  });

  it("lists text alphabetically after the numbers", () => {
    mount(["pear", 10, "Apple", 2]);
    openMenu();
    expect(listed()).toEqual(["2", "10", "Apple", "pear"]);
  });

  it("calls its two sorts Sort ascending and Sort descending", () => {
    mount([3, 1, 2]);
    openMenu();
    expect(items().slice(0, 2)).toEqual(["Sort ascending", "Sort descending"]);
  });

  it("sorts the column by value when Sort ascending or Sort descending is chosen", () => {
    const s = mount([100, 2, 23, 1]);
    openMenu();
    act(() => void [...document.querySelectorAll<HTMLButtonElement>(".pli-grid-filtermenu .pli-menu-item")].find((b) => b.textContent === "Sort ascending")!.click());
    expect([2, 3, 4, 5].map((r) => s.value("Sheet1", `A${r}`))).toEqual([1, 2, 23, 100]);
    openMenu();
    act(() => void [...document.querySelectorAll<HTMLButtonElement>(".pli-grid-filtermenu .pli-menu-item")].find((b) => b.textContent === "Sort descending")!.click());
    expect([2, 3, 4, 5].map((r) => s.value("Sheet1", `A${r}`))).toEqual([100, 23, 2, 1]);
  });
});
