// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SheetSession, createWorkbook } from "@pli.dev/sheets";
import { PliSheet } from "../src";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
let answer = true;
let asked: string[] = [];

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 400 });
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute("open"); };
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  answer = true;
  asked = [];
  window.confirm = (m?: string) => (asked.push(String(m)), answer);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const cellXY = (row: number, col: number) => ({ clientX: 48 + (col - 1) * 64 + 10, clientY: 24 + (row - 1) * 20 + 10 });
const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
const sink = () => q<HTMLTextAreaElement>(".pli-grid-sink");
const pointer = (type: string, xy: { clientX: number; clientY: number }) => act(() => void q(".pli-grid-scroller").dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...xy })));
const click = (row: number, col: number) => (pointer("pointerdown", cellXY(row, col)), pointer("pointerup", cellXY(row, col)));
const key = (k: string, init: KeyboardEventInit = {}) => act(() => void sink().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init })));
const type = (text: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(sink(), text);
    sink().dispatchEvent(new Event("input", { bubbles: true }));
  });
const btn = (e: Element, init: MouseEventInit = {}) => act(() => void e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...init })));
const dataMenu = () => [...host.querySelectorAll<HTMLElement>(".pli-menubar button")].find((b) => b.textContent === "Data")!;
const item = (text: string) => [...document.querySelectorAll<HTMLElement>("[role=menuitem], [role=menuitemcheckbox]")].find((e) => e.textContent?.includes(text))!;

function mount(setup: (s: SheetSession) => void) {
  const session = new SheetSession(createWorkbook("t", ["Sheet1", "Lists"]), { now: () => 45000 });
  setup(session);
  act(() => root.render(<PliSheet session={session} />));
  return session;
}

const sizeBox = () => host.querySelector<HTMLInputElement>('input[aria-label="Font size"]')!;
const sizeBtn = (label: string) => host.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!;
const setSize = (text: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(sizeBox(), text);
    sizeBox().dispatchEvent(new Event("input", { bubbles: true }));
  });
const enter = () => act(() => void sizeBox().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));

describe("the font size in the toolbar", () => {
  it("shows the size of the active cell and steps through the usual sizes", () => {
    const s = mount((x) => {
      x.setValues("Sheet1", "A1", [["big"], ["plain"]]);
      x.setStyle("Sheet1", "A1", { fontSize: 14 });
    });
    click(1, 1);
    expect(sizeBox().value).toBe("14");
    btn(sizeBtn("Increase font size"));
    expect(s.cell("Sheet1", "A1")?.s?.fontSize).toBe(16);
    btn(sizeBtn("Decrease font size"));
    btn(sizeBtn("Decrease font size"));
    expect(s.cell("Sheet1", "A1")?.s?.fontSize).toBe(12);
    click(2, 1);
    expect(sizeBox().value).toBe("10"); // a cell with no size of its own is drawn at 10 points
    btn(sizeBtn("Increase font size"));
    expect(s.cell("Sheet1", "A2")?.s?.fontSize).toBe(11);
  });

  it("takes a size typed in, for every selected cell, and ignores nonsense", () => {
    const s = mount((x) => x.setValues("Sheet1", "A1", [["a"], ["b"]]));
    pointer("pointerdown", cellXY(1, 1));
    pointer("pointermove", cellXY(2, 1));
    pointer("pointerup", cellXY(2, 1));
    setSize("18");
    enter();
    expect(s.cell("Sheet1", "A1")?.s?.fontSize).toBe(18);
    expect(s.cell("Sheet1", "A2")?.s?.fontSize).toBe(18);
    setSize("0");
    enter();
    expect(s.cell("Sheet1", "A1")?.s?.fontSize).toBe(18);
    expect(sizeBox().value).toBe("18");
    setSize("9.5");
    enter();
    expect(s.cell("Sheet1", "A1")?.s?.fontSize).toBe(9.5);
  });

  it("makes a row taller for text in a large size, and leaves usual sizes alone", () => {
    mount((x) => {
      x.setValues("Sheet1", "A1", [["big"], ["usual"]]);
      x.setStyle("Sheet1", "A1", { fontSize: 24 });
      x.setStyle("Sheet1", "A2", { fontSize: 11 });
    });
    const tops = [...host.querySelectorAll<HTMLElement>(".pli-cell")].filter((c) => ["big", "usual"].includes(c.textContent ?? ""));
    const height = (t: string) => parseFloat(tops.find((c) => c.textContent === t)!.style.height);
    expect(height("big")).toBe(40);
    expect(height("usual")).toBe(20);
  });
});
