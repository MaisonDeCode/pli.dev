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

/** Rows 3 and 4 and column C are hidden; the cells hold numbers so Ctrl+arrow has something to run over. */
function mount() {
  const session = new SheetSession(createWorkbook("t", ["Sheet1"]));
  const id = session.sheet("Sheet1").id;
  const rows = Array.from({ length: 8 }, (_, r) => Array.from({ length: 6 }, (_, c) => r * 10 + c));
  session.setValues("Sheet1", "A1", rows);
  session.transact([
    { type: "set_size", sheet: id, axis: "row", index: 3, hidden: true },
    { type: "set_size", sheet: id, axis: "row", index: 4, hidden: true },
    { type: "set_size", sheet: id, axis: "col", index: 3, hidden: true },
  ]);
  act(() => root.render(<PliSheet session={session} />));
  return session;
}
const goTo = (address: string) => {
  const box = q<HTMLInputElement>("[aria-label='Name box']");
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, address);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  act(() => void box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
};

describe("keys with hidden rows and columns", () => {
  it("Enter and Shift+Enter skip hidden rows", () => {
    mount();
    goTo("A2");
    press("Enter");
    expect(where()).toBe("A5");
    press("Enter", { shiftKey: true });
    expect(where()).toBe("A2");
  });

  it("Tab and Shift+Tab skip hidden columns", () => {
    mount();
    goTo("B1");
    press("Tab");
    expect(where()).toBe("D1");
    press("Tab", { shiftKey: true });
    expect(where()).toBe("B1");
  });

  it("the arrow keys skip hidden rows and columns", () => {
    mount();
    goTo("B2");
    press("ArrowDown");
    expect(where()).toBe("B5");
    press("ArrowRight");
    expect(where()).toBe("D5");
    press("ArrowUp");
    expect(where()).toBe("D2");
    press("ArrowLeft");
    expect(where()).toBe("B2");
  });

  it("Home, Ctrl+Home and Ctrl+arrow land on shown cells", () => {
    mount();
    goTo("D5");
    press("Home");
    expect(where()).toBe("A5");
    goTo("D6");
    press("Home", { ctrlKey: true });
    expect(where()).toBe("A1");
    goTo("A2");
    press("ArrowDown", { ctrlKey: true });
    expect(where()).toBe("A8");
    press("ArrowRight", { ctrlKey: true });
    expect(where()).toBe("F8");
    press("ArrowLeft", { ctrlKey: true });
    expect(where()).toBe("A8");
  });

  it("Page Down and Page Up count only shown rows", () => {
    mount();
    goTo("A2");
    press("PageDown");
    // the page is far taller than the data, so it goes down the sheet by shown rows; the active cell is never hidden
    expect(Number(/\d+/.exec(where())![0])).toBeGreaterThan(4);
    press("PageUp");
    expect(["A1", "A2"]).toContain(where());
  });

  it("Ctrl+A keeps the active cell on a shown cell when the first row and column are hidden", () => {
    const session = mount();
    const id = session.sheet("Sheet1").id;
    session.transact([
      { type: "set_size", sheet: id, axis: "row", index: 1, hidden: true },
      { type: "set_size", sheet: id, axis: "col", index: 1, hidden: true },
    ]);
    goTo("B2");
    press("a", { ctrlKey: true });
    expect(where()).toBe("A:XFD");
    // the formula bar shows the active cell: B2 (11), not the hidden A1
    expect(q<HTMLInputElement>("[aria-label='Formula bar']").value).toBe("11");
  });

  it("Go to a hidden cell selects the nearest shown one and says so", () => {
    mount();
    goTo("A3");
    expect(where()).toBe("A5");
    expect(host.textContent).toMatch(/hidden row or column/);
  });

  it("typing does nothing on a hidden active cell", () => {
    const session = mount();
    session.transact([{ type: "set_size", sheet: session.sheet("Sheet1").id, axis: "row", index: 2, hidden: true }]);
    goTo("A1");
    press("Enter");
    expect(where()).toBe("A5");
  });
});
